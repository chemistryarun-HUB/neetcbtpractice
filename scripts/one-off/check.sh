# Read only. Prints counts and error messages, never student data.
H=(-H "apikey: $K" -H "Authorization: Bearer $K")
echo "OUT rows readable with public key: $(curl -s "$U/rest/v1/students?select=id" "${H[@]}" | jq -r 'if type=="array" then length else .message end')"
echo "OUT rows through attempts join: $(curl -s "$U/rest/v1/test_attempts?select=id,students(id)&students=not.is.null&limit=5" "${H[@]}" | jq -r 'if type=="array" then length else .message end')"
echo "OUT login function: $(curl -s -X POST "$U/rest/v1/rpc/student_login" "${H[@]}" -H 'content-type: application/json' -d '{"p_roll":"no-such-roll","p_password":"x"}' | jq -r .message)"
echo "OUT questions still readable: $(curl -s -o /dev/null -w '%{http_code}' "$U/rest/v1/questions?select=id&limit=1" "${H[@]}")"
