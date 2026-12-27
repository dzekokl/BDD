<?php
if (PHP_SAPI !== 'cli') exit;
require_once __DIR__.'/../src/db.php';
$http = curl_init();
curl_setopt_array($http, [CURLOPT_COOKIEFILE=>'', CURLOPT_RETURNTRANSFER=>true, CURLOPT_TIMEOUT=>10]);
function request($path, $status, $body=null, $headers=[]) {
    global $http;
    curl_setopt($http, CURLOPT_HTTPHEADER, $headers);
    curl_setopt($http, CURLOPT_URL, 'http://127.0.0.1:8319/'.$path);
    if ($body !== null) curl_setopt($http, CURLOPT_POSTFIELDS, json_encode($body));
    else curl_setopt($http, CURLOPT_HTTPGET, true);
    $result = curl_exec($http);
    $code = curl_getinfo($http, CURLINFO_RESPONSE_CODE);
    if ($code !== $status) throw new RuntimeException("$path : $code au lieu de $status ".curl_error($http));
    echo "OK $code $path\n";
    return $result;
}
function connectUser($email, $status=200, $password='Demo@2026') {
    return json_decode(request('api/public/login.php', $status, compact('email','password')), true);
}
request('club.html',302);
request('api/public/activites.php',401);
connectUser('y.bennani@enset-media.ac.ma',401,'incorrect');
$email = bin2hex(random_bytes(10)).'@enset-media.ac.ma';
db()->prepare("INSERT INTO Personne(nom,prenom,email,mot_de_passe_hash,actif) VALUES ('Test','Inactif',?,?,0)")
    ->execute([$email,password_hash('Demo@2026', PASSWORD_DEFAULT)]);
try {
    connectUser($email,401);
} finally {
    db()->prepare('DELETE FROM Personne WHERE email=?')->execute([$email]);
}
foreach (['y.bennani'=>'club','s.elamrani'=>'parrain','ade'=>'ade','rve'=>'vie-etudiante','admin'=>'direction'] as $name=>$page) {
    $email = $name.'@enset-media.ac.ma';
    $login = connectUser($email); $actor = $login['actor']; $csrf = $login['csrf'];
    $me = json_decode(request('api/public/me.php',200), true)['actor'];
    if ($me['email'] !== $email || $actor !== $me) throw new RuntimeException('Profil incorrect');
    $st = db()->prepare('SELECT derniere_connexion FROM Personne WHERE email=?');
    $st->execute([$email]);
    if (!$st->fetchColumn()) throw new RuntimeException('Date absente');
    if (!str_contains(request("$page.html",200),'window.n7Actor=')) throw new RuntimeException('Profil absent');
    request($page==='club'?'ade.html':'club.html',403);
    request('api/public/logout.php',403,[]);                       // sans jeton CSRF : refusé, la session reste ouverte
    request('api/public/me.php',200);
    request('api/public/logout.php',200,[],['X-CSRF-Token: '.$csrf]);
    request("$page.html",302);
}
