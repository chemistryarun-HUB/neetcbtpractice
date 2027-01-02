for c in batch no_such_column; do
  echo "$c: $(curl -s -o /tmp/o -w '%{http_code}' "$U/rest/v1/students?select=$c&limit=1" -H "apikey: $K" -H "Authorization: Bearer $K") bytes=$(wc -c < /tmp/o) code=$(grep -o '"code":"[^"]*"' /tmp/o)"
done
