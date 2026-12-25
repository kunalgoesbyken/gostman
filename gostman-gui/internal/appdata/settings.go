package appdata

import (
	"encoding/json"

	"github.com/kunalgoesbyken/gostman/engine"
)

type CertificateFiles struct {
	Host            string `json:"host"`
	CertFile        string `json:"certFile"`
	KeyFile         string `json:"keyFile"`
	Passphrase      string `json:"passphrase,omitempty"`
	PassphraseSaved bool   `json:"passphraseSaved,omitempty"`
}

type Settings struct {
	ProxyMode    string             `json:"proxyMode"`
	ProxyURL     string             `json:"proxyUrl"`
	ProxyBypass  string             `json:"proxyBypass"`
	ProxyAuth    string             `json:"proxyAuth"`
	Certificates []CertificateFiles `json:"certificates"`
	CAFile       string             `json:"caFile"`
	Resolve      []string           `json:"resolve"`
	IPFamily     string             `json:"ipFamily"`
}

func (s *Settings) UnmarshalJSON(data []byte) error {
	type plain Settings
	saved := struct {
		plain
		ProxyNegotiate bool `json:"proxyNegotiate"`
	}{}
	if err := json.Unmarshal(data, &saved); err != nil {
		return err
	}
	*s = Settings(saved.plain)
	s.ProxyAuth = engine.ProxyAuthOf(s.ProxyAuth, saved.ProxyNegotiate)
	return nil
}

func ReadSettings() (Settings, error) {
	dataMutex.RLock()
	defer dataMutex.RUnlock()
	return readSettings()
}
