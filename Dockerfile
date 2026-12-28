# ./build.sh produces both static cross-compiled binaries and the web bundle.
FROM scratch AS runtime
ARG TARGETARCH
COPY --chmod=0555 bin/gerak-${TARGETARCH} /gerak
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/gerak"]

FROM runtime AS web
ENV FORMLAB_WEB_ONLY=1
COPY --chmod=0555 web/dist/ /web/dist/

FROM runtime AS server
ENV FORMLAB_SYNC_DIR=/data/sessions
COPY --chown=65532:65532 --chmod=0700 deploy/empty/ /data/
VOLUME ["/data"]

FROM server AS combined
COPY --chmod=0555 web/dist/ /web/dist/
