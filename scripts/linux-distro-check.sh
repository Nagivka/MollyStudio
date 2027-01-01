#!/usr/bin/env bash
# Disposable CI container only. Package installation is never run on user PCs.
# The application package is installed the way a user would do it, so a missing
# dependency or a broken sandbox helper fails here instead of on a desktop.
set -euo pipefail
test "${CI:-}" = true
test "${HOST_UID:-0}" -ne 0
export DEBIAN_FRONTEND=noninteractive PATH="/opt/node/bin:$PATH"
mode=installed
# Job logs need a GitHub account, annotations do not.
log=$(mktemp)
exec > >(tee "$log") 2>&1
report() { sleep 1; printf '::error title=%s::%s\n' "$(. /etc/os-release; echo "$PRETTY_NAME")" "$( (tail -n 8 "$log"; echo "fonts: $(fc-list 2>/dev/null | wc -l)"; tail -qn 20 .test-output/packaged-process*.log 2>/dev/null) | cut -c1-300 | sed 's/%/%25/g' | sed ':a;N;$!ba;s/\n/%0A/g')"; }
trap report ERR
if command -v apt-get >/dev/null; then
  apt-get update
  apt-get install -y --no-install-recommends xvfb xauth dbus-x11 libglib2.0-bin shared-mime-info libatomic1 libstdc++6
  apt-get install -y --no-install-recommends ./dist/*x64-linux.deb
elif command -v dnf >/dev/null; then
  dnf -y --setopt=install_weak_deps=False install xorg-x11-server-Xvfb xorg-x11-xauth dbus-x11 glib2 shared-mime-info shadow-utils util-linux libatomic libstdc++
  dnf -y --setopt=install_weak_deps=False --nogpgcheck install ./dist/*x64-linux.rpm
elif command -v zypper >/dev/null; then
  # This image has no fonts at all, unlike any openSUSE desktop.
  zypper --non-interactive refresh
  zypper --non-interactive install --no-recommends xorg-x11-server-Xvfb xvfb-run xauth glib2-tools dejavu-fonts shared-mime-info shadow util-linux libatomic1 libstdc++6
  zypper --non-interactive install --no-recommends --allow-unsigned-rpm ./dist/*x64-linux.rpm
elif command -v pacman >/dev/null; then
  pacman -Syu --noconfirm --needed xorg-server-xvfb xorg-xauth gtk3 nss alsa-lib mesa libcups glib2 dbus shadow
  mode=appimage
else
  echo 'Unsupported CI package manager' >&2; exit 1
fi
mkdir -p .test-output
if [ "$mode" = appimage ]; then
  exe=$(realpath ./dist/*x64-linux.AppImage)
  chmod 755 "$exe"
else
  exe=$(command -v mollystudio)
  runtime=$(dirname "$(readlink -f "$exe")")
  test -u "$runtime/chrome-sandbox"
  ldd "$runtime/mollystudio" > .test-output/linux-libraries.txt
  if grep 'not found' .test-output/linux-libraries.txt; then echo 'The package misses a dependency' >&2; exit 1; fi
fi
getent group "$HOST_GID" >/dev/null || groupadd -g "$HOST_GID" mollyqa
useradd -m -o -u "$HOST_UID" -g "$HOST_GID" mollyqa
chown -R "$HOST_UID:$HOST_GID" .test-output
# Some distributions reset PATH when switching users.
runuser -u mollyqa -- xvfb-run -a "$(command -v node)" scripts/packaged-platform-smoke.cjs "$exe" "$mode"
