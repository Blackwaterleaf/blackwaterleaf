#!/usr/bin/env bash
# Read-only: identifies the container that publishes :80/:443 and what restarts it.
set +e
pid=$(pgrep -x nginx | while read p; do
  cmd=$(tr '\0' ' ' < "/proc/$p/cmdline"); ppid=$(awk '{print $4}' "/proc/$p/stat")
  case "$cmd" in "nginx: master process nginx -g daemon off; "*) echo "$p $ppid";; esac
done | head -1)
echo "stray master/ppid: $pid"
p=${pid%% *}; shim=${pid##* }
echo "=== cgroup ==="; cat /proc/$p/cgroup 2>/dev/null
echo "=== shim cmdline ==="; tr '\0' ' ' < /proc/$shim/cmdline 2>/dev/null; echo
echo "=== docker ps -a ==="
docker ps -a --format 'table {{.ID}}\t{{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}\t{{.Label "com.docker.compose.project"}}'
echo "=== port mapping ==="
docker ps -a --format '{{.ID}} {{.Names}} {{.Ports}}' | grep -E ':80->|:443->|:80-|:443-'
echo "=== systemd docker units ==="
systemctl list-units --all --no-pager 2>/dev/null | grep -Ei 'aurora|studio|nginx|docker-compose' 
echo "=== containers outside docker ps? ==="
ps -eo pid,ppid,args | grep -E 'containerd-shim|runc' | grep -v grep | head
echo "=== inspect restart policy of all containers ==="
for c in $(docker ps -aq); do
  echo "$c $(docker inspect -f '{{.Name}} image={{.Config.Image}} restart={{.HostConfig.RestartPolicy.Name}} started={{.State.StartedAt}} compose={{index .Config.Labels "com.docker.compose.project"}} workdir={{index .Config.Labels "com.docker.compose.project.working_dir"}}' $c 2>/dev/null)"
done
echo "=== DONE ==="
