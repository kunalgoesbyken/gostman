package updates

import (
	"context"
	"crypto/ed25519"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/versioncheck"
)

const (
	githubDownloads    = versioncheck.ReleasesPage + "/download/"
	releaseTimeout     = 15 * time.Second
	maxReleaseBytes    = 1 << 20
	releaseUnavailable = "GitHub answered with HTTP %d"
	checksumsAsset     = "SHA256SUMS"
	signatureAsset     = checksumsAsset + ".sig"
	maxRedirects       = 10
)

var githubAssetHosts = []string{"github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"}

type Release struct {
	Version  string `json:"version"`
	URL      string `json:"url"`
	Newer    bool   `json:"newer"`
	Installs bool   `json:"installs"`
	Download string `json:"download,omitempty"`
}

type githubAsset struct {
	Name string `json:"name"`
	URL  string `json:"browser_download_url"`
	Size int64  `json:"size"`
}

type githubRelease struct {
	TagName string        `json:"tag_name"`
	HTMLURL string        `json:"html_url"`
	Assets  []githubAsset `json:"assets"`
}

type updateSource struct {
	latest     string
	downloads  string
	hosts      []string
	plainHTTP  bool
	manualOnly bool
	keys       []ed25519.PublicKey
}

type releaseChecksums struct {
	sums      githubAsset
	signature githubAsset
}

func githubSource(manualOnly bool, keys []ed25519.PublicKey) updateSource {
	return updateSource{latest: versioncheck.LatestReleaseAPI, downloads: githubDownloads, hosts: githubAssetHosts, manualOnly: manualOnly, keys: keys}
}

func (s updateSource) permits(release githubRelease, address string) bool {
	return release.TagName != "" && strings.HasPrefix(address, s.downloads+release.TagName+"/") && !strings.Contains(strings.TrimPrefix(address, s.downloads), "..")
}

func (s updateSource) follows(target *url.URL) bool {
	secure := target.Scheme == "https" || (s.plainHTTP && target.Scheme == "http")
	return secure && slices.Contains(s.hosts, target.Host)
}

func (s updateSource) client(transport http.RoundTripper) *http.Client {
	return &http.Client{
		Transport: transport,
		CheckRedirect: func(next *http.Request, via []*http.Request) error {
			if len(via) >= maxRedirects || !s.follows(next.URL) {
				return http.ErrUseLastResponse
			}
			return nil
		},
	}
}

func (r githubRelease) asset(name string) (githubAsset, bool) {
	for _, asset := range r.Assets {
		if asset.Name == name {
			return asset, true
		}
	}
	return githubAsset{}, false
}

func (r githubRelease) version() string {
	return strings.TrimPrefix(r.TagName, "v")
}

func releasePage(address string) string {
	if strings.HasPrefix(address, versioncheck.ReleasesPage+"/") {
		return address
	}
	return versioncheck.ReleasesPage
}

func (s *Updates) fetchRelease(ctx context.Context, source updateSource) (githubRelease, error) {
	ctx, cancel := context.WithTimeout(ctx, releaseTimeout)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, source.latest, nil)
	if err != nil {
		return githubRelease{}, err
	}
	request.Header.Set("Accept", "application/vnd.github+json")
	request.Header.Set("User-Agent", "Gostman/"+s.version)
	response, err := source.client(s.net.UpdatePolicy().Transport(false)).Do(request)
	if err != nil {
		return githubRelease{}, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return githubRelease{}, fmt.Errorf(releaseUnavailable, response.StatusCode)
	}
	var latest githubRelease
	if err := json.NewDecoder(io.LimitReader(response.Body, maxReleaseBytes)).Decode(&latest); err != nil {
		return githubRelease{}, err
	}
	return latest, nil
}

func installableAsset(release githubRelease, source updateSource, plan installPlan) (githubAsset, releaseChecksums, bool) {
	if source.manualOnly || !plan.installs() || len(source.keys) == 0 {
		return githubAsset{}, releaseChecksums{}, false
	}
	asset, hasAsset := release.asset(plan.Asset)
	sums, hasSums := release.asset(checksumsAsset)
	signature, hasSignature := release.asset(signatureAsset)
	usable := hasAsset && hasSums && hasSignature && source.permits(release, asset.URL) && source.permits(release, sums.URL) && source.permits(release, signature.URL)
	return asset, releaseChecksums{sums: sums, signature: signature}, usable
}

func (s *Updates) LatestRelease() (Release, error) {
	source := releaseSource(s.keys)
	latest, err := s.fetchRelease(s.core.Context(), source)
	if err != nil {
		return Release{}, err
	}
	version := latest.version()
	plan := currentInstall()
	_, _, installs := installableAsset(latest, source, plan)
	release := Release{Version: version, URL: releasePage(latest.HTMLURL), Newer: versioncheck.Newer(version, s.version), Installs: installs}
	if asset, found := latest.asset(plan.Download); found && source.permits(latest, asset.URL) {
		release.Download = asset.URL
	}
	return release, nil
}
