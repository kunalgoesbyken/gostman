package network

import (
	"os"

	"github.com/kunalgoesbyken/gostman/engine"
	"gostman-gui/internal/appdata"
)

func certificateFiles(certificates []appdata.CertificateFiles) []engine.CertificateFiles {
	files := make([]engine.CertificateFiles, len(certificates))
	for i, entry := range certificates {
		files[i] = engine.CertificateFiles{Host: entry.Host, CertFile: entry.CertFile, KeyFile: entry.KeyFile, Passphrase: entry.Passphrase}
	}
	return files
}

func globalConfig(settings appdata.Settings) (engine.NetworkConfig, error) {
	files := engine.NetworkFiles{
		ProxyMode:    settings.ProxyMode,
		ProxyURL:     settings.ProxyURL,
		ProxyBypass:  settings.ProxyBypass,
		ProxyLevel:   engine.ProxyLevelApp,
		ProxyAuth:    settings.ProxyAuth,
		Certificates: certificateFiles(settings.Certificates),
		Resolve:      settings.Resolve,
		IPFamily:     settings.IPFamily,
	}
	if settings.CAFile != "" {
		files.CAFiles = []string{settings.CAFile}
	}
	config, err := files.Read(os.ReadFile)
	if err != nil {
		return engine.NetworkConfig{}, err
	}
	_, err = engine.NewNetwork(config)
	return config, err
}
