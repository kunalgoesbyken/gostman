const CHECKED = "December 2026"

export const JWT_EXAMPLE = {
  secret: "gostman-example-secret-not-for-real-use",
  token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2F1dGguZXhhbXBsZS5jb20iLCJzdWIiOiJ1c2VyXzhmM2ExYyIsImF1ZCI6Imh0dHBzOi8vYXBpLmV4YW1wbGUuY29tIiwiZXhwIjoxODkzNDU2MDAwLCJqdGkiOiI3YzFkMmY5ZS00YjZhLTRlMGYtOWEzMS01ZDJiOGMwZTZmMTQiLCJzY29wZSI6Im9yZGVyczpyZWFkIG9yZGVyczp3cml0ZSIsImF6cCI6IndlYi1jbGllbnQiLCJlbWFpbCI6ImFkYUBleGFtcGxlLmNvbSIsInJvbGVzIjpbImFkbWluIiwiYmlsbGluZyJdfQ.aIb8nYMTs2BGAlapPENaEDxpRDYuHxp_vpgfR7wwmC4",
}

const decoderPage = {
  path: "tools/jwt-decoder",
  tool: "jwt",
  props: { example: JWT_EXAMPLE },
  title: "JWT Decoder: Decode and Verify JWTs in Your Browser | Gostman",
  description: "Decode a JWT online and verify its signature (HS256, RS256, ES256, PS256, EdDSA) in your browser. The token is never uploaded. Free, with no sign-up.",
  heading: "JWT decoder: read and verify a token in your browser",
  blurb: "Decode a JWT, read its claims and check the signature without uploading it.",
  intro: "Paste a JSON Web Token to read its header, its claims and when it expires. Add a secret or a public key to verify the signature. Decoding and verification run in your browser with the Web Crypto API, so the token never leaves your device.",
  sections: [
    {
      heading: "How to decode a JWT",
      steps: [
        { title: "Paste the token.", text: "Copy it from an Authorization header, a cookie or a log. A leading Bearer, line breaks and spaces are removed for you." },
        { title: "Read the parts.", text: "The header, the claims and a table of what each claim means appear as you type. Times are shown in UTC, with the time left or gone once the page has loaded." },
        { title: "Check the warnings.", text: "The tool flags alg none, a missing exp, an expired or not yet valid token, header fields that point to a key, and a very long lifetime." },
        { title: "Verify the signature.", text: "Enter the shared secret for an HS token, or a public key for RS, PS, ES and EdDSA tokens. The result appears on the page. The example token is signed with the fake secret shown in the form, so you can try it." },
      ],
    },
    {
      heading: "Does this decoder upload my token?",
      paragraphs: [
        "No. Splitting the token, decoding the base64url parts, parsing the JSON and checking the signature all run in your browser. Signatures are checked with the Web Crypto API that every current browser ships. The token, the secret and the key are never sent to Gostman or to anyone else, and nothing is stored.",
        "Open in Gostman is the one button that moves the token. It builds a link that carries a new request, with the token as its Bearer value, in the part of the address after #. Browsers never send that part to a server. Anyone you give the link to can read the token.",
      ],
    },
    {
      heading: "Which signatures can be verified",
      items: [
        "HS256, HS384 and HS512 with a shared secret. Type it as text, or paste it as base64 or base64url.",
        "RS256, RS384 and RS512 (RSASSA-PKCS1-v1_5) and PS256, PS384 and PS512 (RSASSA-PSS) with an RSA public key.",
        "ES256, ES384 and ES512 (ECDSA on P-256, P-384 and P-521) with an EC public key. JWS stores the signature as the raw r and s numbers, which is what Web Crypto expects.",
        "EdDSA with an Ed25519 public key, in browsers whose Web Crypto supports Ed25519. Others get a clear message.",
        "Keys as a PEM block (-----BEGIN PUBLIC KEY-----), a single JWK, or a JWKS where the token's kid picks the key. Only the public part of a JWK is used, even if the JWK also holds a private key.",
        "The key type follows the token's alg. A public key is never used as an HMAC secret, which is the mix-up behind the algorithm confusion attack.",
      ],
    },
    {
      heading: "What a valid signature does not tell you",
      paragraphs: [
        "A valid signature proves that the holder of the key issued these exact bytes. It does not prove the token is still good. Your server also has to check exp and nbf, that iss is the issuer you trust, and that aud names your service. RFC 8725 lists the checks a verifier should make.",
        "Encrypted tokens (JWE, five parts) cannot be decoded without the decryption key. The tool shows the header, which is not encrypted, and says so.",
      ],
    },
    {
      heading: "Sources",
      paragraphs: [
        "Claim meanings follow RFC 7519 section 4 and, for scope, azp and the other common claims, OpenID Connect Core and RFC 9068. The signature rules follow RFC 7515 (JWS), RFC 7518 (algorithms) and RFC 8037 (EdDSA). The warnings follow RFC 8725, the JWT best current practices.",
      ],
      links: [
        { href: "https://www.rfc-editor.org/rfc/rfc7519", label: "RFC 7519: JSON Web Token" },
        { href: "https://www.rfc-editor.org/rfc/rfc7515", label: "RFC 7515: JSON Web Signature" },
        { href: "https://www.rfc-editor.org/rfc/rfc8725", label: "RFC 8725: JWT best current practices" },
      ],
    },
  ],
  faq: {
    heading: "Questions",
    entries: [
      { question: "Is my token sent anywhere?", answer: "No. Decoding and verification run in your browser, and the token, secret and key are never uploaded or stored. The only button that moves the token is Open in Gostman, which puts it in a link fragment that browsers do not send to a server." },
      { question: "Can this JWT decoder work offline?", answer: "Yes, once the page has loaded. Decoding and verification need no network request, so you can switch off your connection and keep using the tool. Open in Gostman needs the Gostman app." },
      { question: "How do I verify a JWT signature?", answer: "Paste the token, then enter the key in the Verify signature form. For HS256, HS384 and HS512 that is the shared secret. For RS, PS, ES and EdDSA algorithms it is the issuer's public key as a PEM block, a JWK or a JWKS. The result says whether the signature matches." },
      { question: "Why does it say my token has expired?", answer: "The exp claim is a time in seconds since 1 January 1970 UTC. The token must not be accepted at or after that time. The tool compares exp with the clock of your device, so a wrong device clock gives a wrong answer." },
      { question: "What is alg none?", answer: "A token with alg none is not signed, so anyone can write or edit it. A server must never accept one as proof of identity. The tool shows a warning when it sees it." },
      { question: "Can it decode an encrypted JWT?", answer: "No. A token with five parts is a JWE, and its payload can only be read with the decryption key. The tool shows the unencrypted header and explains that the rest is not readable." },
      { question: "Why does my ES256 signature fail to verify?", answer: "JWS wants the raw r and s numbers joined together, 64 bytes for ES256. Some libraries produce a DER-encoded signature instead, which is a different format. The tool tells you when the length is wrong." },
    ],
  },
  related: ["tools/set-cookie-parser", "tools/http-header-inspector", "tools/curl-converter", "tools/openapi-viewer"],
  checked: CHECKED,
}

export const jwtFamily = {
  title: "JWT",
  blurb: "Decode a token and verify its signature without uploading it.",
  pages: [decoderPage],
}
