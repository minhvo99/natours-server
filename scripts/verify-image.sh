#!/usr/bin/env bash
set -euo pipefail
image=${1:?Usage: verify-image.sh ghcr.io/owner/repo@sha256:digest}
repo=${GITHUB_REPOSITORY:?GITHUB_REPOSITORY must be set}
server=${GITHUB_SERVER_URL:-https://github.com}
expected="ghcr.io/$(printf '%s' "$repo" | tr '[:upper:]' '[:lower:]')@sha256:"
digest=${image#"$expected"}
if [[ "$image" != "$expected"* || ! "$digest" =~ ^[a-f0-9]{64}$ ]]; then
   echo 'Refusing image: use an immutable digest from this repository.' >&2
   exit 1
fi
workflow=.github/workflows/reusable-docker.yml
cosign verify \
   --certificate-identity "${server}/${repo}/${workflow}@refs/heads/main" \
   --certificate-github-workflow-repository "$repo" \
   --certificate-oidc-issuer https://token.actions.githubusercontent.com \
   "$image" >/dev/null

gh attestation verify "oci://${image}" \
   --repo "$repo" \
   --signer-workflow "${repo}/${workflow}" \
   --source-ref refs/heads/main \
   --deny-self-hosted-runners

sbom=$(docker buildx imagetools inspect "$image" --format '{{ json .SBOM }}')
if ! grep -q 'SPDX' <<< "$sbom"; then
   echo 'Refusing image: SPDX SBOM is missing.' >&2
   exit 1
fi
printf 'Verified signature, provenance and SBOM: %s\n' "$image"
