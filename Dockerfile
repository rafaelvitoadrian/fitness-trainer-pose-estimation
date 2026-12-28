# Build web/dist and bin/gerak-* with ./build.sh before building the image.
FROM scratch
ARG TARGETARCH
COPY --chmod=0555 bin/gerak-${TARGETARCH} /gerak
COPY --chmod=0555 web/dist/ /web/dist/
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/gerak"]
ENV FORMLAB_SYNC_DIR=/data/sessions
COPY --chown=65532:65532 --chmod=0700 deploy/empty/ /data/
VOLUME ["/data"]
