# Read only. Prints error messages and a row count, never student data.
rpc() { echo "$1: $(curl -s -X POST "$U/rest/v1/rpc/$1" -H "apikey: $K" -H "Authorization: Bearer $K" -H 'content-type: application/json' -d "$2" | jq -r '.message // "UNEXPECTED: no error"')"; }
N=00000000-0000-4000-8000-000000000000
rpc student_login '{"p_roll":"no-such-roll","p_password":"x"}'
rpc student_me "{\"p_token\":\"$N\"}"
rpc student_change_password "{\"p_token\":\"$N\",\"p_new\":\"abcdefg\"}"
rpc faculty_students "{\"p_token\":\"$N\"}"
rpc admin_set_student_password "{\"p_student_id\":\"$N\",\"p_password\":\"abcdefg\"}"
echo "rows readable with public key: $(curl -s -I "$U/rest/v1/students?select=id" -H "apikey: $K" -H "Authorization: Bearer $K" -H 'Prefer: count=exact' | grep -i content-range)"
echo "hashed passwords: $(curl -s -I "$U/rest/v1/students?select=id&password_hash=like.%242*" -H "apikey: $K" -H "Authorization: Bearer $K" -H 'Prefer: count=exact' | grep -i content-range)"
echo "columns the new app asks for: $(curl -s -o /dev/null -w '%{http_code}' "$U/rest/v1/students?select=id,name,roll_number,class,exam,neet_year,medium,is_active,is_first_login,phone_student,phone_mother,phone_father,created_at&limit=0" -H "apikey: $K" -H "Authorization: Bearer $K")"
