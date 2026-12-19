# ==============================================================================
# CodeAtelier Tier-2 Remote Polyglot Runner — Hardened Linux Deployment Template
# ==============================================================================
# STATUS: UNEXECUTED DEPLOYMENT TEMPLATE (Linux x86_64/arm64 + gVisor runsc / Firecracker)
# Local Windows development does NOT build or run this image; `/api/v1/execute/remote`
# uses `DisabledLocalAdapter` (HTTP 503 REMOTE_COMPILER_UNCONFIGURED) until a remote
# Linux worker URL and signing secret are provisioned.
#
# Before deploying to production:
#   1. Pin EVERY base image tag to an immutable `@sha256:<digest>`.
#   2. Pin nsjail commit SHA and verify Go 1.23 tarball SHA-256 from go.dev/dl.
#   3. Run container with: `--runtime=runsc --network=none --read-only --pids-limit=24
#      --memory=256m --cap-drop=ALL --security-opt=no-new-privileges
#      --tmpfs /work:rw,nosuid,nodev,noexec,size=16m,uid=65534,gid=65534`
#      (use a separate artifact-exec mount for the post-compile run phase).
# ==============================================================================

# ---------- Stage 1: Build nsjail from pinned source ----------
FROM debian:bookworm-slim AS nsjail-builder

ARG NSJAIL_REF=<PIN_NSJAIL_COMMIT_SHA>

RUN apt-get update && apt-get install -y --no-install-recommends \
      autoconf bison build-essential ca-certificates flex git \
      libnl-route-3-dev libprotobuf-dev libtool pkg-config protobuf-compiler \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /src
# Replace placeholder ref with a verified immutable commit SHA in CI.
RUN echo "Pin NSJAIL_REF=${NSJAIL_REF} before building in CI" >&2 \
    && git clone --depth 1 https://github.com/google/nsjail.git /src/nsjail \
    && make -C /src/nsjail -j"$(nproc)"

# ---------- Stage 2: Minimal hardened runtime ----------
# Replace with pinned digest: debian:bookworm-slim@sha256:<PIN_DIGEST>
FROM debian:bookworm-slim AS runner

ARG GO_VERSION=1.23.6
ARG GO_ARCH=amd64
ARG GO_SHA256=<PIN_SHA256_FROM_GO_DEV_DL>

ENV DEBIAN_FRONTEND=noninteractive \
    LC_ALL=C \
    CGO_ENABLED=0 \
    GOMAXPROCS=1 \
    GOPROXY=off \
    GOSUMDB=off \
    JAVA_TOOL_OPTIONS="" \
    HOME=/work \
    PATH=/usr/local/go/bin:/usr/bin:/bin

# Install only the required compilers/runtimes (zero curl, wget, ssh, sudo, or python).
# Production builds should pin exact Debian snapshot package versions or GCC 14 toolchain.
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates \
      g++ \
      libnl-route-3-200 \
      libprotobuf32 \
      openjdk-21-jdk-headless \
      tzdata \
    && rm -rf /var/lib/apt/lists/* /usr/share/doc/* /usr/share/man/*

# Install Go 1.23 offline toolchain and remove download utilities immediately afterward.
# Production CI MUST supply the verified GO_SHA256 build arg.
ADD --chmod=0644 https://go.dev/dl/go${GO_VERSION}.linux-${GO_ARCH}.tar.gz /tmp/go.tar.gz
RUN if [ "${GO_SHA256}" = "<PIN_SHA256_FROM_GO_DEV_DL>" ]; then \
      echo "ERROR: Set --build-arg GO_SHA256=<verified sha256> before building" >&2; exit 1; \
    fi \
    && echo "${GO_SHA256}  /tmp/go.tar.gz" | sha256sum -c - \
    && tar -C /usr/local -xzf /tmp/go.tar.gz \
    && rm -f /tmp/go.tar.gz \
    && go env -w CGO_ENABLED=0 GOPROXY=off GOSUMDB=off

# Copy compiled nsjail binary and static configuration
COPY --from=nsjail-builder /src/nsjail/nsjail /usr/local/bin/nsjail
COPY nsjail.cfg /etc/nsjail/nsjail.cfg

# Prepare read-only sandbox directories and unprivileged /work mountpoint (UID/GID 65534)
RUN mkdir -p /work /etc/nsjail /rootfs \
    && chmod 0700 /work \
    && chown 65534:65534 /work \
    && chmod 0555 /usr/local/bin/nsjail \
    && chmod 0444 /etc/nsjail/nsjail.cfg \
    # Strip suid/sgid bits across image for defense-in-depth
    && find / -xdev -perm /6000 -type f -exec chmod a-s {} + || true

# Note on tmpfs /work expectations:
# - Compile phase: mount /work as `tmpfs` (`size=16m,nosuid,nodev,noexec,uid=65534,gid=65534`)
#   with a separate 16m artifact directory only for emitted binaries/bytecode.
# - Run phase: bind-mount the compiled artifact read-only (exec enabled only on artifact path)
#   and mount scratch /tmp as `noexec`.
VOLUME ["/work"]

# Drop permanently to nobody:nogroup (65534:65534). Never run user code as root.
USER 65534:65534
WORKDIR /work

# Replace entrypoint with your signed worker daemon binary wrapping `nsjail --config /etc/nsjail/nsjail.cfg`.
# Zero signing secrets or API keys may be baked into this image.
ENTRYPOINT ["/usr/local/bin/nsjail", "--config", "/etc/nsjail/nsjail.cfg", "--"]
CMD ["/bin/true"]
