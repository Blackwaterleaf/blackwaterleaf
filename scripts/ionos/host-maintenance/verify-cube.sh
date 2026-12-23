#!/usr/bin/env bash
for ip in 217.154.174.160 31.70.96.77; do
  echo "== $ip"
  curl -s --max-time 15 --resolve www.blackwaterleaf.com:443:$ip -o /tmp/b.html -w 'https www -> %{http_code} verify=%{ssl_verify_result}\n' https://www.blackwaterleaf.com/
  grep -oE '<title>[^<]*</title>' /tmp/b.html | head -1
  curl -s --max-time 15 --resolve blackwaterleaf.com:443:$ip -o /tmp/c.html -w 'https apex -> %{http_code} verify=%{ssl_verify_result}\n' https://blackwaterleaf.com/
  echo "healthz -> $(curl -s --max-time 10 --resolve www.blackwaterleaf.com:443:$ip https://www.blackwaterleaf.com/healthz | head -c 140)"
  echo "http -> $(curl -s --max-time 10 --resolve blackwaterleaf.com:80:$ip -o /dev/null -w '%{http_code} %{redirect_url}' http://blackwaterleaf.com/)"
  timeout 8 openssl s_client -connect $ip:443 -servername blackwaterleaf.com </dev/null 2>/dev/null | openssl x509 -noout -subject -enddate -ext subjectAltName 2>/dev/null | tr '\n' ' '; echo
  timeout 6 bash -c "echo > /dev/tcp/$ip/22" 2>/dev/null && echo "ssh:22 open" || echo "ssh:22 closed/filtered"
  for p in 3000 3306 8080; do timeout 4 bash -c "echo > /dev/tcp/$ip/$p" 2>/dev/null && echo "port $p OPEN" || echo "port $p closed"; done
done
