package updates

import (
	"bufio"
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/versioncheck"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/core"
	"gostman-gui/internal/network"
)

const (
	updateStateEvent = "update:state"

	phaseIdle        = ""
	phaseDownloading = "downloading"
	phaseVerifying   = "verifying"
	phaseReady       = "ready"
	phaseInstalling  = "installing"
	phaseFailed      = "failed"

	failureNetwork     = "network"
	failureUnsupported = "unsupported"
	failureUnverified  = "unverified"
	failureMismatch    = "mismatch"
	failureStorage     = "storage"
	failureInstall     = "install"

	updatesDirectory = "updates"
	stagedFileName   = "staged.json"
	partialSuffix    = ".part"
	maxUpdateBytes   = 768 << 20
	maxChecksumBytes = 1 << 16
	downloadTimeout  = 30 * time.Minute
	progressEvery    = 120 * time.Millisecond
	updateFileMode   = 0o755
	updateFolderMode = 0o700

	updateFailedLog = "the update to %s failed (%s): %s"
	notReady        = "no verified update is waiting to be installed"
	alreadyBusy     = "an update is already being downloaded or installed"
	noNewerRelease  = "the latest release (%s) is not newer than this version (%s)"
	downloadRefused = "the download answered with HTTP %d"
	downloadTooBig  = "the download is larger than %d MB"
	missingSum      = "SHA256SUMS has no line for %s"
	sumMismatch     = "expected SHA-256 %s, received %s"
)

type UpdateState struct {
	Phase          string `json:"phase"`
	Version        string `json:"version,omitempty"`
	Received       int64  `json:"received"`
	Total          int64  `json:"total"`
	Failure        string `json:"failure,omitempty"`
	Detail         string `json:"detail,omitempty"`
	Method         string `json:"method"`
	Manager        string `json:"manager,omitempty"`
	AsksPermission bool   `json:"asksPermission,omitempty"`
}

type stagedUpdate struct {
	Version string `json:"version"`
	Asset   string `json:"asset"`
	Method  string `json:"method"`
	Sha256  string `json:"sha256"`

	Companion       string `json:"companion,omitempty"`
	CompanionSha256 string `json:"companionSha256,omitempty"`
}

type Updates struct {
	core    *core.Core
	net     *network.Network
	version string
	updater
}

func New(app *core.Core, net *network.Network, version, releaseKey string) *Updates {
	return &Updates{core: app, net: net, version: version, updater: updater{key: parseKey(releaseKey)}}
}

type updater struct {
	mu          sync.Mutex
	state       UpdateState
	staged      *stagedUpdate
	cancel      context.CancelFunc
	autoInstall bool
	key         ed25519.PublicKey
	emitted     time.Time
}

func isBusy(phase string) bool {
	return phase == phaseDownloading || phase == phaseVerifying || phase == phaseInstalling
}

func updatesFolder() string {
	return filepath.Join(appdata.Dir, updatesDirectory)
}

func stagedPath(staged stagedUpdate) string {
	return filepath.Join(updatesFolder(), staged.Version, staged.Asset)
}

func effectiveInstall(key ed25519.PublicKey) installPlan {
	if releaseSource(key).manualOnly {
		plan := currentInstall()
		return manualInstall(plan.Manager, plan.Download)
	}
	return currentInstall()
}

func (u *updater) snapshot() UpdateState {
	u.mu.Lock()
	defer u.mu.Unlock()
	return u.described()
}

func (u *updater) described() UpdateState {
	plan := effectiveInstall(u.key)
	state := u.state
	state.Method = plan.Method
	state.Manager = plan.Manager
	state.AsksPermission = plan.asksPermission()
	return state
}

func (s *Updates) announceUpdate(force bool) {
	u := &s.updater
	u.mu.Lock()
	if !force && time.Since(u.emitted) < progressEvery {
		u.mu.Unlock()
		return
	}
	u.emitted = time.Now()
	state := u.described()
	u.mu.Unlock()
	if ctx := s.core.Started(); ctx != nil {
		wailsruntime.EventsEmit(ctx, updateStateEvent, state)
	}
}

func (s *Updates) setUpdate(state UpdateState) {
	s.updater.mu.Lock()
	s.updater.state = state
	s.updater.mu.Unlock()
	s.announceUpdate(true)
}

func (s *Updates) failUpdate(version, failure string, err error) {
	detail := ""
	if err != nil {
		detail = err.Error()
	}
	log.Printf(updateFailedLog, version, failure, detail)
	s.setUpdate(UpdateState{Phase: phaseFailed, Version: version, Failure: failure, Detail: detail})
}

func (s *Updates) UpdateState() UpdateState {
	return s.updater.snapshot()
}

func (s *Updates) SetAutoInstall(enabled bool) {
	s.updater.mu.Lock()
	s.updater.autoInstall = enabled
	s.updater.mu.Unlock()
}

func (s *Updates) DownloadUpdate(version string) (UpdateState, error) {
	u := &s.updater
	u.mu.Lock()
	if isBusy(u.state.Phase) {
		u.mu.Unlock()
		return u.snapshot(), errors.New(alreadyBusy)
	}
	ctx, cancel := context.WithTimeout(s.core.Context(), downloadTimeout)
	u.cancel = cancel
	u.state = UpdateState{Phase: phaseDownloading, Version: version}
	u.mu.Unlock()
	s.announceUpdate(true)
	go func() {
		defer cancel()
		s.downloadUpdate(ctx)
	}()
	return u.snapshot(), nil
}

func (s *Updates) CancelUpdate() {
	u := &s.updater
	u.mu.Lock()
	cancel := u.cancel
	u.cancel = nil
	busy := u.state.Phase == phaseDownloading || u.state.Phase == phaseVerifying
	if u.state.Phase == phaseFailed {
		u.state = UpdateState{}
	}
	u.mu.Unlock()
	if cancel != nil && busy {
		cancel()
	}
	s.announceUpdate(true)
}

type updateTarget struct {
	version   string
	asset     githubAsset
	companion githubAsset
	sums      releaseChecksums
	plan      installPlan
	client    *http.Client
	key       ed25519.PublicKey
}

type updateFailure struct {
	code string
	err  error
}

func failed(code string, err error) *updateFailure {
	return &updateFailure{code: code, err: err}
}

func (s *Updates) resolveUpdate(ctx context.Context) (updateTarget, *updateFailure) {
	source := releaseSource(s.key)
	release, err := s.fetchRelease(ctx, source)
	if err != nil {
		return updateTarget{version: s.updater.snapshot().Version}, failed(failureNetwork, err)
	}
	target := updateTarget{version: release.version(), plan: effectiveInstall(s.key), client: source.client(s.net.UpdatePolicy().Transport(false)), key: source.key}
	if !versioncheck.Newer(target.version, s.version) {
		return target, failed(failureUnsupported, fmt.Errorf(noNewerRelease, target.version, s.version))
	}
	asset, sums, usable := installableAsset(release, source, target.plan)
	if usable {
		target.asset, target.sums = asset, sums
		target.companion = companionAsset(release, source, target.plan)
		return target, nil
	}
	if _, found := release.asset(target.plan.Asset); found && target.plan.installs() {
		return target, failed(failureUnverified, nil)
	}
	return target, failed(failureUnsupported, nil)
}

func (s *Updates) stageUpdate(ctx context.Context, target updateTarget) (stagedUpdate, *updateFailure) {
	sums, err := s.fetchSums(ctx, target.client, target.sums, target.key, target.version)
	if err != nil {
		return stagedUpdate{}, failed(failureUnverified, err)
	}
	expected, err := checksumIn(sums, target.asset.Name)
	if err != nil {
		return stagedUpdate{}, failed(failureUnverified, err)
	}
	staged := stagedUpdate{Version: target.version, Asset: target.asset.Name, Method: target.plan.Method, Sha256: expected}
	path := stagedPath(staged)
	if err := os.MkdirAll(filepath.Dir(path), updateFolderMode); err != nil {
		return staged, failed(failureStorage, err)
	}
	if target.companion.Name != "" {
		if failure := s.stageCompanion(ctx, target, &staged, sums); failure != nil {
			return staged, failure
		}
	}
	received, err := s.fetchAsset(ctx, target.client, target.asset, path+partialSuffix, target.version)
	if err != nil {
		return staged, failed(failureNetwork, err)
	}
	s.setUpdate(UpdateState{Phase: phaseVerifying, Version: target.version, Received: target.asset.Size, Total: target.asset.Size})
	if received != expected {
		return staged, failed(failureMismatch, nil)
	}
	if err := os.Rename(path+partialSuffix, path); err != nil {
		return staged, failed(failureStorage, err)
	}
	if err := writeStaged(staged); err != nil {
		return staged, failed(failureStorage, err)
	}
	return staged, nil
}

func (s *Updates) downloadUpdate(ctx context.Context) {
	target, failure := s.resolveUpdate(ctx)
	if failure != nil {
		s.endDownload(ctx, target.version, failure)
		return
	}
	s.setUpdate(UpdateState{Phase: phaseDownloading, Version: target.version, Total: target.asset.Size})
	s.updater.mu.Lock()
	s.updater.staged = nil
	s.updater.mu.Unlock()
	os.RemoveAll(updatesFolder())
	staged, failure := s.stageUpdate(ctx, target)
	if failure != nil {
		os.RemoveAll(updatesFolder())
		s.endDownload(ctx, target.version, failure)
		return
	}
	s.updater.mu.Lock()
	s.updater.staged = &staged
	s.updater.cancel = nil
	s.updater.mu.Unlock()
	s.setUpdate(UpdateState{Phase: phaseReady, Version: target.version})
}

func (s *Updates) endDownload(ctx context.Context, version string, failure *updateFailure) {
	if errors.Is(ctx.Err(), context.Canceled) {
		s.setUpdate(UpdateState{})
		return
	}
	s.failUpdate(version, failure.code, failure.err)
}

func (s *Updates) fetch(ctx context.Context, client *http.Client, address string) (*http.Response, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		return nil, err
	}
	request.Header.Set("User-Agent", "Gostman/"+s.version)
	request.Header.Set("Accept", "application/octet-stream")
	response, err := client.Do(request)
	if err != nil {
		return nil, err
	}
	if response.StatusCode != http.StatusOK {
		response.Body.Close()
		return nil, fmt.Errorf(downloadRefused, response.StatusCode)
	}
	return response, nil
}

func (s *Updates) fetchSmall(ctx context.Context, client *http.Client, address string) ([]byte, error) {
	response, err := s.fetch(ctx, client, address)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	return io.ReadAll(io.LimitReader(response.Body, maxChecksumBytes))
}

func (s *Updates) fetchSums(ctx context.Context, client *http.Client, checksums releaseChecksums, key ed25519.PublicKey, version string) ([]byte, error) {
	sums, err := s.fetchSmall(ctx, client, checksums.sums.URL)
	if err != nil {
		return nil, err
	}
	signature, err := s.fetchSmall(ctx, client, checksums.signature.URL)
	if err != nil {
		return nil, err
	}
	if err := verifySigned(key, sums, signature); err != nil {
		return nil, err
	}
	if err := verifyVersion(sums, version); err != nil {
		return nil, err
	}
	return sums, nil
}

func checksumIn(sums []byte, asset string) (string, error) {
	lines := bufio.NewScanner(bytes.NewReader(sums))
	for lines.Scan() {
		if digest, found := checksumFor(lines.Text(), asset); found {
			return digest, nil
		}
	}
	return "", fmt.Errorf(missingSum, asset)
}

func checksumFor(line, asset string) (string, bool) {
	fields := strings.Fields(line)
	if len(fields) != 2 || strings.TrimPrefix(fields[1], "*") != asset {
		return "", false
	}
	digest := strings.ToLower(fields[0])
	if decoded, err := hex.DecodeString(digest); err != nil || len(decoded) != sha256.Size {
		return "", false
	}
	return digest, true
}

type progressWriter struct {
	updates  *Updates
	version  string
	received int64
	total    int64
}

func (p *progressWriter) Write(chunk []byte) (int, error) {
	p.received += int64(len(chunk))
	p.updates.mu.Lock()
	p.updates.state = UpdateState{Phase: phaseDownloading, Version: p.version, Received: p.received, Total: p.total}
	p.updates.mu.Unlock()
	p.updates.announceUpdate(false)
	return len(chunk), nil
}

func (s *Updates) fetchAsset(ctx context.Context, client *http.Client, asset githubAsset, path, version string) (string, error) {
	response, err := s.fetch(ctx, client, asset.URL)
	if err != nil {
		return "", err
	}
	defer response.Body.Close()
	total := asset.Size
	if response.ContentLength > 0 {
		total = response.ContentLength
	}
	if total > maxUpdateBytes {
		return "", fmt.Errorf(downloadTooBig, maxUpdateBytes>>20)
	}
	file, err := os.OpenFile(path, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, updateFileMode)
	if err != nil {
		return "", err
	}
	hash := sha256.New()
	progress := &progressWriter{updates: s, version: version, total: total}
	written, err := io.Copy(io.MultiWriter(file, hash, progress), io.LimitReader(response.Body, maxUpdateBytes+1))
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return "", err
	}
	if written > maxUpdateBytes {
		return "", fmt.Errorf(downloadTooBig, maxUpdateBytes>>20)
	}
	return hex.EncodeToString(hash.Sum(nil)), nil
}

func writeStaged(staged stagedUpdate) error {
	encoded, err := json.Marshal(staged)
	if err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(updatesFolder(), stagedFileName), encoded, appdata.PrivateFile)
}

func readStaged() (stagedUpdate, bool) {
	var staged stagedUpdate
	encoded, err := os.ReadFile(filepath.Join(updatesFolder(), stagedFileName))
	if err != nil || json.Unmarshal(encoded, &staged) != nil {
		return staged, false
	}
	if staged.Asset != filepath.Base(staged.Asset) || staged.Version != filepath.Base(staged.Version) || staged.Companion != filepath.Base(staged.Companion) {
		return staged, false
	}
	return staged, true
}

func fileDigest(path string) (string, error) {
	file, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer file.Close()
	hash := sha256.New()
	if _, err := io.Copy(hash, file); err != nil {
		return "", err
	}
	return hex.EncodeToString(hash.Sum(nil)), nil
}

func RestoreOnStart(s *Updates) {
	plan := effectiveInstall(s.key)
	clearReplaced(plan)
	staged, found := readStaged()
	if !found {
		os.RemoveAll(updatesFolder())
		return
	}
	if !versioncheck.Newer(staged.Version, s.version) || staged.Method != plan.Method {
		os.RemoveAll(updatesFolder())
		return
	}
	digest, err := fileDigest(stagedPath(staged))
	if err != nil || digest != staged.Sha256 || !companionIntact(staged) {
		os.RemoveAll(updatesFolder())
		return
	}
	s.updater.mu.Lock()
	if s.updater.state.Phase != phaseIdle {
		s.updater.mu.Unlock()
		return
	}
	s.updater.staged = &staged
	s.updater.state = UpdateState{Phase: phaseReady, Version: staged.Version}
	s.updater.mu.Unlock()
	s.announceUpdate(true)
}

func clearReplaced(plan installPlan) {
	switch plan.Method {
	case methodPortable, methodAppImage:
		discardAsides(plan.Target)
	case methodBundle:
		os.RemoveAll(filepath.Join(filepath.Dir(plan.Target), bundleStaging))
	}
	if cli := versioncheck.CliBeside(plan.Target); cli != "" {
		discardAsides(cli)
	}
}

func (u *updater) takeStaged() (stagedUpdate, bool) {
	u.mu.Lock()
	defer u.mu.Unlock()
	if u.staged == nil || u.state.Phase != phaseReady {
		return stagedUpdate{}, false
	}
	staged := *u.staged
	u.state = UpdateState{Phase: phaseInstalling, Version: staged.Version}
	return staged, true
}

func applyStaged(staged stagedUpdate, plan installPlan) error {
	digest, err := fileDigest(stagedPath(staged))
	if err != nil {
		return err
	}
	if digest != staged.Sha256 {
		return fmt.Errorf(sumMismatch, staged.Sha256, digest)
	}
	if err := applyCompanion(staged, plan); err != nil {
		return err
	}
	switch plan.Method {
	case methodPortable, methodAppImage:
		return replaceFile(stagedPath(staged), plan.Target)
	case methodBundle:
		return replaceBundle(stagedPath(staged), plan.Target)
	}
	return nil
}

func (s *Updates) RestartToUpdate() error {
	plan := effectiveInstall(s.key)
	staged, found := s.updater.takeStaged()
	if !found || staged.Method != plan.Method {
		return errors.New(notReady)
	}
	s.announceUpdate(true)
	if err := applyStaged(staged, plan); err != nil {
		s.installFailed(staged, err)
		return err
	}
	if err := relaunchAfterExit(plan, stagedPath(staged)); err != nil {
		s.installFailed(staged, err)
		return err
	}
	wailsruntime.Quit(s.core.Context())
	return nil
}

func (s *Updates) installFailed(staged stagedUpdate, err error) {
	s.failUpdate(staged.Version, failureInstall, err)
}

func InstallOnQuit(s *Updates) {
	plan := effectiveInstall(s.key)
	s.updater.mu.Lock()
	auto := s.updater.autoInstall
	s.updater.mu.Unlock()
	if !auto || !plan.appliesOnQuit() {
		return
	}
	staged, found := s.updater.takeStaged()
	if !found || staged.Method != plan.Method {
		return
	}
	if err := applyStaged(staged, plan); err != nil {
		log.Printf(updateFailedLog, staged.Version, failureInstall, err)
	}
}
