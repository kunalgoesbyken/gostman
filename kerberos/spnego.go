package kerberos

import (
	"bytes"
	"encoding/asn1"
)

const (
	tagNegTokenInit = 0
	tagNegTokenResp = 1

	negStateCompleted = 0
	negStateRejected  = 2
)

var (
	ntlmSignature = []byte("NTLMSSP\x00")
	oidNTLM       = asn1.ObjectIdentifier{1, 3, 6, 1, 4, 1, 311, 2, 2, 10}
)

type negTokenInit struct {
	MechTypes []asn1.ObjectIdentifier `asn1:"explicit,tag:0"`
	ReqFlags  asn1.BitString          `asn1:"explicit,optional,tag:1"`
	MechToken []byte                  `asn1:"explicit,optional,tag:2"`
}

type negTokenResp struct {
	NegState      asn1.Enumerated       `asn1:"explicit,optional,tag:0"`
	SupportedMech asn1.ObjectIdentifier `asn1:"explicit,optional,tag:1"`
	ResponseToken []byte                `asn1:"explicit,optional,tag:2"`
}

func negotiationToken(token []byte) (asn1.RawValue, bool) {
	var outer asn1.RawValue
	if _, err := asn1.Unmarshal(token, &outer); err != nil {
		return outer, false
	}
	if outer.Class != asn1.ClassApplication || outer.Tag != 0 {
		return outer, outer.Class == asn1.ClassContextSpecific
	}
	var mechanism asn1.ObjectIdentifier
	rest, err := asn1.Unmarshal(outer.Bytes, &mechanism)
	if err != nil {
		return outer, false
	}
	var choice asn1.RawValue
	if _, err := asn1.Unmarshal(rest, &choice); err != nil {
		return choice, false
	}
	return choice, true
}

func usesNTLM(token []byte) bool {
	if bytes.HasPrefix(token, ntlmSignature) {
		return true
	}
	choice, found := negotiationToken(token)
	if !found {
		return false
	}
	switch choice.Tag {
	case tagNegTokenInit:
		var init negTokenInit
		if _, err := asn1.Unmarshal(choice.Bytes, &init); err != nil {
			return false
		}
		if len(init.MechToken) > 0 {
			return bytes.HasPrefix(init.MechToken, ntlmSignature)
		}
		return len(init.MechTypes) > 0 && init.MechTypes[0].Equal(oidNTLM)
	case tagNegTokenResp:
		var resp negTokenResp
		if _, err := asn1.Unmarshal(choice.Bytes, &resp); err != nil {
			return false
		}
		return bytes.HasPrefix(resp.ResponseToken, ntlmSignature) || resp.SupportedMech.Equal(oidNTLM)
	}
	return false
}
