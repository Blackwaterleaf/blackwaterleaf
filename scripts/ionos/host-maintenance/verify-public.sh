#!/usr/bin/env bash
# Runs on the GitHub runner (outside IONOS): verifies the Natur app on its public IP.
set +e
ip=31.70.96.77
for h in www.blackwaterleaf.com blackwaterleaf.com; do
  code=$(curl -s --max-time 15 --resolve $h:443:$ip -o /tmp/b.html -w '%{http_code} verify=%{ssl_verify_result}' https://$h/)
  echo "$h https -> $code | $(grep -oE '<title>[^<]*</title>' /tmp/b.html | head -1)"
done
echo "healthz -> $(curl -s --max-time 10 --resolve www.blackwaterleaf.com:443:$ip https://www.blackwaterleaf.com/healthz | head -c 120)"
echo "http->  $(curl -s --max-time 10 --resolve blackwaterleaf.com:80:$ip -o /dev/null -w '%{http_code} -> %{redirect_url}' http://blackwaterleaf.com/)"
echo "robots  -> $(curl -s --max-time 10 --resolve www.blackwaterleaf.com:443:$ip -o /dev/null -w '%{http_code}' https://www.blackwaterleaf.com/robots.txt)"
echo "sitemap -> $(curl -s --max-time 10 --resolve www.blackwaterleaf.com:443:$ip -o /dev/null -w '%{http_code}' https://www.blackwaterleaf.com/sitemap.xml)"
echo "caddy?  :"; timeout 8 openssl s_client -connect $ip:443 -servername www.blackwaterleaf.com </dev/null 2>/dev/null | openssl x509 -noout -subject -enddate
