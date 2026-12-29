#!/usr/bin/env bash
set -euo pipefail
tag=${GITHUB_REF_NAME:?}
version=$(./release/check-version.sh "$tag")
for suffix in Android8 release; do test -s "dist/Formlab-$version-$suffix.apk"; done
cp release/Checklist.md "dist/Checklist-Formlab-$version.md"
git archive --format=zip --prefix=Formlab-server/ -o "dist/Formlab-$version-server.zip" HEAD:deploy
cd dist
sha256sum Formlab-*.apk Formlab-*.zip Checklist-*.md > SHA256SUMS.txt
cat > ../notes.md <<NOTES
**Android 9 ke atas** pilih [APK utama](https://github.com/$GITHUB_REPOSITORY/releases/download/$tag/Formlab-$version-release.apk).
**Android 8.0 dan 8.1** pilih [APK Android 8](https://github.com/$GITHUB_REPOSITORY/releases/download/$tag/Formlab-$version-Android8.apk).

Pasang di atas versi 1.3.x atau 1.4.x tanpa menghapus aplikasi. Jika masih di 1.2, sinkronkan ke server pribadi dan cek riwayat melalui web **sebelum** memperbarui. Penyimpanan WebView lama tidak dapat dibaca langsung oleh aplikasi native.

**Sprint 8** menghadirkan program pribadi, kalender latihan, saran kenaikan target, rekor, hari beruntun, enam pencapaian, peta otot interaktif dan perbandingan teknik 7, 28 atau 90 hari. Pengaturan program disimpan per perangkat. Sinkronisasi sesi bersifat opsional.

Lite, Full dan Heavy tersedia offline. Di web, tunggu **Siap offline** saat pertama terhubung. Perbarui Caddyfile agar cache dan suara dapat diakses. Paket server berisi Docker Compose untuk Linux AMD64 dan ARM64. [Panduan](https://github.com/$GITHUB_REPOSITORY/blob/$tag/deploy/README.md) · [Hasil CI](https://github.com/$GITHUB_REPOSITORY/actions/runs/$CI_RUN) · [Verifikasi APK](https://github.com/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID).

Pengujian Android memakai emulator. Performa, kamera dan encoder video bergantung perangkat. Skor merupakan estimasi gerakan.
NOTES
if ! gh release view "$tag" >/dev/null 2>&1; then
  gh release create "$tag" --verify-tag --draft --title "Formlab $version · Android, web dan server" --notes-file ../notes.md
fi
test "$(gh release view "$tag" --json isDraft --jq .isDraft)" = true
gh release upload "$tag" Formlab-*.apk Formlab-*.zip Checklist-*.md SHA256SUMS.txt --clobber
gh release view "$tag" --json assets --jq '.assets[].name' | sort > ../uploaded
printf '%s\n' Formlab-*.apk Formlab-*.zip Checklist-*.md SHA256SUMS.txt | sort | diff - ../uploaded
gh release edit "$tag" --draft=false --latest --notes-file ../notes.md
