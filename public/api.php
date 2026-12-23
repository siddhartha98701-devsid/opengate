<?php
/**
 * OpenGate Overseas Education Consultancy — PHP REST API, PDF & ICS Router
 * Supports PDO SQLite, native SQLite3 extension, and zero-dependency JSON storage fallback
 * for IONOS Hosting Plus (Apache + mod_rewrite + PHP 7.4/8.x).
 */

ini_set('display_errors', '0');
error_reporting(E_ALL);

function send_json(int $status, array $payload): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        $json = '{"error":"JSON encoding error"}';
    }
    header('Content-Length: ' . strlen($json));
    echo $json;
    exit;
}

function send_bytes(int $status, string $bytes, string $contentType, string $filename = ''): void {
    http_response_code($status);
    header('Content-Type: ' . $contentType);
    header('Content-Length: ' . strlen($bytes));
    header('Cache-Control: no-store');
    if ($filename !== '') {
        $safe = preg_replace('/[^A-Za-z0-9._-]/', '-', $filename);
        header('Content-Disposition: attachment; filename="' . $safe . '"');
    }
    echo $bytes;
    exit;
}

// ---------------------------------------------------------------------------
// Storage Abstraction: pdo_sqlite -> sqlite3 -> json fallback
// ---------------------------------------------------------------------------

function resolve_db_path(): string {
    $envPath = getenv('OPENGATE_DB_PATH');
    $localDb = __DIR__ . '/data/opengate.db';
    $parentDb = dirname(__DIR__) . '/data/opengate.db';

    if ($envPath !== false && trim($envPath) !== '') {
        return trim($envPath);
    }
    if (is_file($localDb)) {
        return $localDb;
    }
    if (is_file($parentDb)) {
        return $parentDb;
    }
    return $localDb;
}

function detect_storage_mode(): string {
    $dbFile = resolve_db_path();
    $hasDb = is_file($dbFile);

    if (extension_loaded('pdo_sqlite') && ($hasDb || is_writable(dirname($dbFile)))) {
        return 'pdo_sqlite';
    }
    if (class_exists('SQLite3') && ($hasDb || is_writable(dirname($dbFile)))) {
        return 'sqlite3';
    }
    return 'json';
}

function get_pdo(): PDO {
    $dbPath = resolve_db_path();
    $dir = dirname($dbPath);
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
    $pdo = new PDO('sqlite:' . $dbPath, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA busy_timeout = 5000;');
    ensure_sqlite_tables_pdo($pdo);
    return $pdo;
}

function get_sqlite3(): SQLite3 {
    $dbPath = resolve_db_path();
    $dir = dirname($dbPath);
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
    $db = new SQLite3($dbPath);
    $db->busyTimeout(5000);
    ensure_sqlite_tables_native($db);
    return $db;
}

function sqlite_submission_ddl(): string {
    return '
        CREATE TABLE IF NOT EXISTS assessments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reference_code TEXT UNIQUE NOT NULL,
            source_form TEXT NOT NULL,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL,
            gpa_raw TEXT NOT NULL,
            english_score TEXT NOT NULL,
            study_level TEXT NOT NULL,
            target_country TEXT NOT NULL,
            test_status TEXT NOT NULL,
            eligibility_score INTEGER NOT NULL,
            result_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS consultations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            confirmation_code TEXT UNIQUE NOT NULL,
            countries TEXT NOT NULL,
            intake TEXT NOT NULL,
            counseling_mode TEXT NOT NULL,
            education_level TEXT NOT NULL,
            target_degree TEXT NOT NULL,
            gpa_raw TEXT NOT NULL,
            test_statuses TEXT NOT NULL,
            preferred_date TEXT NOT NULL,
            preferred_time TEXT NOT NULL,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL,
            country_dial TEXT NOT NULL,
            phone TEXT NOT NULL,
            city TEXT NOT NULL,
            counselor_name TEXT NOT NULL,
            notes TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS applications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            application_ref TEXT UNIQUE NOT NULL,
            program_ids TEXT NOT NULL,
            program_names TEXT NOT NULL,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL,
            phone TEXT NOT NULL,
            gpa_raw TEXT NOT NULL,
            intake TEXT NOT NULL,
            statement_note TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS contact_inquiries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticket_ref TEXT UNIQUE NOT NULL,
            hub_city TEXT NOT NULL,
            category TEXT NOT NULL,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL,
            phone TEXT NOT NULL,
            message TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS newsletter_subscribers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE NOT NULL,
            subscribed_at TEXT NOT NULL
        );
    ';
}

function ensure_sqlite_tables_pdo(PDO $pdo): void {
    $exists = $pdo->query("SELECT name FROM sqlite_master WHERE type='table' AND name='assessments'")->fetchColumn();
    if (!$exists) {
        $pdo->exec(sqlite_submission_ddl());
    }
}

function ensure_sqlite_tables_native(SQLite3 $db): void {
    $exists = $db->querySingle("SELECT name FROM sqlite_master WHERE type='table' AND name='assessments'");
    if (!$exists) {
        $db->exec(sqlite_submission_ddl());
    }
}

function json_catalog_read(string $name): array {
    $path = __DIR__ . '/data/' . $name . '.json';
    if (!is_file($path)) {
        return [];
    }
    $raw = file_get_contents($path);
    if ($raw === false) {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function json_submissions_dir(): string {
    $dir = __DIR__ . '/data/submissions';
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
    return $dir;
}

function json_submission_read(string $table): array {
    $path = json_submissions_dir() . '/' . $table . '.json';
    if (!is_file($path)) {
        return [];
    }
    $raw = file_get_contents($path);
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function json_submission_append(string $table, array $row): void {
    $path = json_submissions_dir() . '/' . $table . '.json';
    $fp = fopen($path, 'c+');
    if ($fp === false) {
        throw new RuntimeException("Unable to open storage file for {$table}");
    }
    try {
        if (!flock($fp, LOCK_EX)) {
            throw new RuntimeException("Unable to lock storage file for {$table}");
        }
        $stat = fstat($fp);
        $size = is_array($stat) ? (int)$stat['size'] : 0;
        rewind($fp);
        $raw = $size > 0 ? fread($fp, $size) : '';
        $rows = ($raw !== false && trim($raw) !== '') ? json_decode($raw, true) : [];
        if (!is_array($rows)) {
            $rows = [];
        }
        $rows[] = $row;
        $encoded = json_encode($rows, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
        rewind($fp);
        ftruncate($fp, 0);
        fwrite($fp, $encoded === false ? '[]' : $encoded);
        fflush($fp);
        flock($fp, LOCK_UN);
    } finally {
        fclose($fp);
    }
}

function store_query_all(string $mode, string $sql, array $params = []): array {
    if ($mode === 'pdo_sqlite') {
        $pdo = get_pdo();
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }
    if ($mode === 'sqlite3') {
        $db = get_sqlite3();
        $stmt = $db->prepare($sql);
        foreach ($params as $idx => $val) {
            $type = is_int($val) ? SQLITE3_INTEGER : (is_float($val) ? SQLITE3_FLOAT : SQLITE3_TEXT);
            $stmt->bindValue($idx + 1, $val, $type);
        }
        $res = $stmt->execute();
        $rows = [];
        while ($row = $res->fetchArray(SQLITE3_ASSOC)) {
            $rows[] = $row;
        }
        $db->close();
        return $rows;
    }
    return [];
}

function store_exec(string $mode, string $sql, array $params = []): void {
    if ($mode === 'pdo_sqlite') {
        $pdo = get_pdo();
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return;
    }
    if ($mode === 'sqlite3') {
        $db = get_sqlite3();
        $stmt = $db->prepare($sql);
        foreach ($params as $idx => $val) {
            $type = is_int($val) ? SQLITE3_INTEGER : (is_float($val) ? SQLITE3_FLOAT : SQLITE3_TEXT);
            $stmt->bindValue($idx + 1, $val, $type);
        }
        $stmt->execute();
        $db->close();
    }
}

function hydrate_program_row(array $r): array {
    if (is_string($r['tags'] ?? null)) {
        $tags = json_decode($r['tags'], true);
        $r['tags'] = is_array($tags) ? $tags : [];
    } elseif (!is_array($r['tags'] ?? null)) {
        $r['tags'] = [];
    }

    if (is_string($r['feature_badges'] ?? null)) {
        $badges = json_decode($r['feature_badges'], true);
        $r['feature_badges'] = is_array($badges) ? $badges : [];
    } elseif (!is_array($r['feature_badges'] ?? null)) {
        $r['feature_badges'] = [];
    }

    $r['tuition_usd'] = (int)($r['tuition_usd'] ?? 0);
    $r['living_cost_usd'] = (int)($r['living_cost_usd'] ?? 0);
    $r['qs_rank'] = (int)($r['qs_rank'] ?? 999);
    $r['deadline_days'] = (int)($r['deadline_days'] ?? 365);
    $r['min_gpa'] = (float)($r['min_gpa'] ?? 3.0);
    $r['min_ielts'] = (float)($r['min_ielts'] ?? 6.5);
    $r['work_years'] = (float)($r['work_years'] ?? 1.0);
    return $r;
}

function store_get_destinations(string $mode): array {
    if ($mode === 'json') {
        return json_catalog_read('destinations');
    }
    return store_query_all($mode, 'SELECT * FROM destinations');
}

function store_get_programs(string $mode): array {
    $rows = $mode === 'json'
        ? json_catalog_read('programs')
        : store_query_all($mode, 'SELECT * FROM programs');
    return array_map('hydrate_program_row', $rows);
}

function store_get_program(string $mode, string $id): ?array {
    if ($mode === 'json') {
        foreach (store_get_programs('json') as $r) {
            if (($r['id'] ?? '') === $id) {
                return $r;
            }
        }
        return null;
    }
    $rows = store_query_all($mode, 'SELECT * FROM programs WHERE id = ?', [$id]);
    return !empty($rows) ? hydrate_program_row($rows[0]) : null;
}

function store_get_cases(string $mode): array {
    if ($mode === 'json') {
        return json_catalog_read('cases');
    }
    return store_query_all($mode, 'SELECT * FROM success_cases');
}

function store_get_case(string $mode, string $id): ?array {
    if ($mode === 'json') {
        foreach (json_catalog_read('cases') as $r) {
            if (($r['id'] ?? '') === $id) {
                return $r;
            }
        }
        return null;
    }
    $rows = store_query_all($mode, 'SELECT * FROM success_cases WHERE id = ?', [$id]);
    return $rows[0] ?? null;
}

function store_get_consultation(string $mode, string $code): ?array {
    if ($mode === 'json') {
        foreach (json_submission_read('consultations') as $r) {
            if (($r['confirmation_code'] ?? '') === $code) {
                return $r;
            }
        }
        return null;
    }
    $rows = store_query_all($mode, 'SELECT * FROM consultations WHERE confirmation_code = ?', [$code]);
    return $rows[0] ?? null;
}

function store_get_stats(string $mode): array {
    $checklists = load_visa_checklists();
    if ($mode === 'json') {
        return [
            'curated_programs' => count(json_catalog_read('programs')),
            'published_cases' => count(json_catalog_read('cases')),
            'live_bookings' => count(json_submission_read('consultations')),
            'live_assessments' => count(json_submission_read('assessments')),
            'destinations' => count(json_catalog_read('destinations')),
            'visa_checklists' => count($checklists),
        ];
    }
    return [
        'curated_programs' => (int)(store_query_all($mode, 'SELECT COUNT(*) AS c FROM programs')[0]['c'] ?? 0),
        'published_cases' => (int)(store_query_all($mode, 'SELECT COUNT(*) AS c FROM success_cases')[0]['c'] ?? 0),
        'live_bookings' => (int)(store_query_all($mode, 'SELECT COUNT(*) AS c FROM consultations')[0]['c'] ?? 0),
        'live_assessments' => (int)(store_query_all($mode, 'SELECT COUNT(*) AS c FROM assessments')[0]['c'] ?? 0),
        'destinations' => (int)(store_query_all($mode, 'SELECT COUNT(*) AS c FROM destinations')[0]['c'] ?? 0),
        'visa_checklists' => count($checklists),
    ];
}

function store_insert_assessment(string $mode, array $record): void {
    if ($mode === 'json') {
        json_submission_append('assessments', $record);
        return;
    }
    store_exec(
        $mode,
        'INSERT INTO assessments (
            reference_code, source_form, full_name, email, gpa_raw,
            english_score, study_level, target_country, test_status,
            eligibility_score, result_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
            $record['reference_code'],
            $record['source_form'],
            $record['full_name'],
            $record['email'],
            $record['gpa_raw'],
            $record['english_score'],
            $record['study_level'],
            $record['target_country'],
            $record['test_status'],
            (int)$record['eligibility_score'],
            $record['result_json'],
            $record['created_at'],
        ]
    );
}

function store_insert_consultation(string $mode, array $record): void {
    if ($mode === 'json') {
        json_submission_append('consultations', $record);
        return;
    }
    store_exec(
        $mode,
        'INSERT INTO consultations (
            confirmation_code, countries, intake, counseling_mode,
            education_level, target_degree, gpa_raw, test_statuses,
            preferred_date, preferred_time, full_name, email,
            country_dial, phone, city, counselor_name, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
            $record['confirmation_code'],
            $record['countries'],
            $record['intake'],
            $record['counseling_mode'],
            $record['education_level'],
            $record['target_degree'],
            $record['gpa_raw'],
            $record['test_statuses'],
            $record['preferred_date'],
            $record['preferred_time'],
            $record['full_name'],
            $record['email'],
            $record['country_dial'],
            $record['phone'],
            $record['city'],
            $record['counselor_name'],
            $record['notes'],
            $record['created_at'],
        ]
    );
}

function store_insert_application(string $mode, array $record): void {
    if ($mode === 'json') {
        json_submission_append('applications', $record);
        return;
    }
    store_exec(
        $mode,
        'INSERT INTO applications (
            application_ref, program_ids, program_names, full_name,
            email, phone, gpa_raw, intake, statement_note, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
            $record['application_ref'],
            $record['program_ids'],
            $record['program_names'],
            $record['full_name'],
            $record['email'],
            $record['phone'],
            $record['gpa_raw'],
            $record['intake'],
            $record['statement_note'],
            $record['created_at'],
        ]
    );
}

function store_insert_contact(string $mode, array $record): void {
    if ($mode === 'json') {
        json_submission_append('contact_inquiries', $record);
        return;
    }
    store_exec(
        $mode,
        'INSERT INTO contact_inquiries (
            ticket_ref, hub_city, category, full_name, email, phone, message, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
            $record['ticket_ref'],
            $record['hub_city'],
            $record['category'],
            $record['full_name'],
            $record['email'],
            $record['phone'],
            $record['message'],
            $record['created_at'],
        ]
    );
}

function store_subscribe_newsletter(string $mode, string $email, string $now): bool {
    if ($mode === 'json') {
        foreach (json_submission_read('newsletter_subscribers') as $row) {
            if (strtolower((string)($row['email'] ?? '')) === $email) {
                return false;
            }
        }
        json_submission_append('newsletter_subscribers', [
            'email' => $email,
            'subscribed_at' => $now,
        ]);
        return true;
    }
    $existing = store_query_all($mode, 'SELECT id FROM newsletter_subscribers WHERE email = ?', [$email]);
    if (!empty($existing)) {
        return false;
    }
    store_exec($mode, 'INSERT INTO newsletter_subscribers (email, subscribed_at) VALUES (?, ?)', [$email, $now]);
    return true;
}

function store_get_all_submissions(string $mode): array {
    $tables = ['consultations', 'assessments', 'applications', 'contact_inquiries', 'newsletter_subscribers'];
    $out = [];
    foreach ($tables as $t) {
        if ($mode === 'json') {
            $rows = json_submission_read($t);
            $out[$t] = array_reverse($rows);
        } else {
            $out[$t] = store_query_all($mode, "SELECT * FROM {$t} ORDER BY id DESC LIMIT 500");
        }
    }
    return $out;
}

// ---------------------------------------------------------------------------
// Admin Security, Signed Cookie Sessions & Rate Limiting
// ---------------------------------------------------------------------------

function admin_config_path(): string {
    return json_submissions_dir() . '/.admin.json';
}

function admin_ratelimit_path(): string {
    return json_submissions_dir() . '/.admin-ratelimit.json';
}

function load_admin_config(): array {
    $defaults = [
        'password_hash' => '',
        'hmac_secret' => '',
        'notify_email' => 'info@opengateoverseas.it',
        'notify_enabled' => true,
        'smtp_enabled' => false,
        'smtp_host' => 'smtp.ionos.it',
        'smtp_port' => 465,
        'smtp_user' => 'info@opengateoverseas.it',
        'smtp_pass' => '',
        'created_at' => '',
    ];
    $path = admin_config_path();
    if (!is_file($path)) {
        return $defaults;
    }
    $raw = file_get_contents($path);
    if ($raw === false || trim($raw) === '') {
        return $defaults;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? array_merge($defaults, $decoded) : $defaults;
}

function save_admin_config(array $cfg): void {
    $path = admin_config_path();
    $fp = fopen($path, 'c+');
    if ($fp === false) {
        throw new RuntimeException('Unable to save admin configuration');
    }
    try {
        flock($fp, LOCK_EX);
        rewind($fp);
        ftruncate($fp, 0);
        fwrite($fp, json_encode($cfg, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
        fflush($fp);
        flock($fp, LOCK_UN);
    } finally {
        fclose($fp);
    }
    @chmod($path, 0600);
}

function is_https_request(): bool {
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if (strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https') {
        return true;
    }
    return ((int)($_SERVER['SERVER_PORT'] ?? 80)) === 443;
}

function set_admin_cookie(string $token, int $expiresAt): void {
    setcookie('og_admin_session', $token, [
        'expires' => $expiresAt,
        'path' => '/',
        'secure' => is_https_request(),
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
}

function issue_admin_cookie(array $cfg): void {
    $exp = time() + 43200; // 12 hours
    $payload = base64_encode((string)json_encode(['exp' => $exp, 'v' => 1]));
    $sig = hash_hmac('sha256', $payload, (string)$cfg['hmac_secret']);
    set_admin_cookie($payload . '.' . $sig, $exp);
}

function is_admin_authenticated(array $cfg): bool {
    if (empty($cfg['password_hash']) || empty($cfg['hmac_secret'])) {
        return false;
    }
    $raw = (string)($_COOKIE['og_admin_session'] ?? '');
    if ($raw === '' || strpos($raw, '.') === false) {
        return false;
    }
    $parts = explode('.', $raw, 2);
    if (count($parts) !== 2) {
        return false;
    }
    [$payloadB64, $sig] = $parts;
    $expected = hash_hmac('sha256', $payloadB64, (string)$cfg['hmac_secret']);
    if (!hash_equals($expected, $sig)) {
        return false;
    }
    $decoded = json_decode((string)base64_decode($payloadB64, true), true);
    if (!is_array($decoded) || (int)($decoded['exp'] ?? 0) < time()) {
        return false;
    }
    return true;
}

function check_and_record_login_attempt(bool $recordFailure = false, bool $clear = false): bool {
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $path = admin_ratelimit_path();
    $now = time();
    $window = 900; // 15 minutes
    $maxTries = 8;

    $fp = fopen($path, 'c+');
    if ($fp === false) {
        return true;
    }
    try {
        flock($fp, LOCK_EX);
        $stat = fstat($fp);
        $size = is_array($stat) ? (int)$stat['size'] : 0;
        rewind($fp);
        $raw = $size > 0 ? fread($fp, $size) : '';
        $data = ($raw !== false && trim($raw) !== '') ? json_decode($raw, true) : [];
        if (!is_array($data)) {
            $data = [];
        }

        $entries = array_values(array_filter((array)($data[$ip] ?? []), function ($ts) use ($now, $window): bool {
            return (int)$ts > ($now - $window);
        }));

        if ($clear) {
            unset($data[$ip]);
        } else {
            if (count($entries) >= $maxTries) {
                $data[$ip] = $entries;
                rewind($fp);
                ftruncate($fp, 0);
                fwrite($fp, json_encode($data));
                flock($fp, LOCK_UN);
                return false;
            }
            if ($recordFailure) {
                $entries[] = $now;
            }
            $data[$ip] = $entries;
        }

        rewind($fp);
        ftruncate($fp, 0);
        fwrite($fp, json_encode($data));
        fflush($fp);
        flock($fp, LOCK_UN);
        return true;
    } finally {
        fclose($fp);
    }
}

// ---------------------------------------------------------------------------
// Email Notification Dispatcher (IONOS PHP mail() + Optional SSL SMTP)
// ---------------------------------------------------------------------------

function clean_header_value(string $val): string {
    return trim(str_replace(["\r", "\n", "\0"], '', $val));
}

function log_mail_event(string $to, string $subject, string $transport, bool $ok, string $detail = ''): void {
    try {
        $path = json_submissions_dir() . '/mail_log.json';
        $fp = fopen($path, 'c+');
        if ($fp === false) {
            return;
        }
        flock($fp, LOCK_EX);
        $stat = fstat($fp);
        $size = is_array($stat) ? (int)$stat['size'] : 0;
        rewind($fp);
        $raw = $size > 0 ? fread($fp, $size) : '';
        $rows = ($raw !== false && trim($raw) !== '') ? json_decode($raw, true) : [];
        if (!is_array($rows)) {
            $rows = [];
        }
        array_unshift($rows, [
            'timestamp' => utc_now(),
            'to' => $to,
            'subject' => $subject,
            'transport' => $transport,
            'status' => $ok ? 'sent' : 'failed',
            'detail' => $detail,
        ]);
        $rows = array_slice($rows, 0, 50);
        rewind($fp);
        ftruncate($fp, 0);
        fwrite($fp, json_encode($rows, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
        fflush($fp);
        flock($fp, LOCK_UN);
        fclose($fp);
    } catch (Throwable $e) {
        // Never allow logging failure to interrupt API requests
    }
}

function read_mail_log(): array {
    return json_submission_read('mail_log');
}

function smtp_read_response($sock): string {
    $resp = '';
    while (($line = fgets($sock, 515)) !== false) {
        $resp .= $line;
        if (isset($line[3]) && $line[3] === ' ') {
            break;
        }
    }
    return $resp;
}

function smtp_command($sock, string $cmd, array $expectedCodes): string {
    fwrite($sock, $cmd . "\r\n");
    $resp = smtp_read_response($sock);
    $code = (int)substr($resp, 0, 3);
    if (!in_array($code, $expectedCodes, true)) {
        throw new RuntimeException('SMTP error: ' . trim($resp));
    }
    return $resp;
}

function smtp_send_ssl(array $cfg, string $to, string $subject, string $body, string $replyTo = ''): void {
    $host = trim((string)($cfg['smtp_host'] ?? 'smtp.ionos.it'));
    $port = (int)($cfg['smtp_port'] ?? 465);
    $user = trim((string)($cfg['smtp_user'] ?? 'info@opengateoverseas.it'));
    $pass = (string)($cfg['smtp_pass'] ?? '');
    if ($host === '' || $user === '' || $pass === '') {
        throw new RuntimeException('SMTP host, username, and password are required');
    }

    $scheme = ($port === 587) ? 'tcp://' : 'ssl://';
    $sock = @stream_socket_client($scheme . $host . ':' . $port, $errno, $errstr, 12);
    if (!$sock) {
        throw new RuntimeException("SMTP connect failed ({$errno}): {$errstr}");
    }
    stream_set_timeout($sock, 12);

    try {
        $greet = smtp_read_response($sock);
        if ((int)substr($greet, 0, 3) !== 220) {
            throw new RuntimeException('SMTP greeting failed: ' . trim($greet));
        }
        $serverName = clean_header_value((string)($_SERVER['HTTP_HOST'] ?? 'opengateoverseas.it')) ?: 'opengateoverseas.it';
        smtp_command($sock, "EHLO {$serverName}", [250]);

        if ($port === 587) {
            smtp_command($sock, 'STARTTLS', [220]);
            if (!@stream_socket_enable_crypto($sock, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                throw new RuntimeException('STARTTLS negotiation failed');
            }
            smtp_command($sock, "EHLO {$serverName}", [250]);
        }

        smtp_command($sock, 'AUTH LOGIN', [334]);
        smtp_command($sock, base64_encode($user), [334]);
        smtp_command($sock, base64_encode($pass), [235]);
        smtp_command($sock, 'MAIL FROM:<' . clean_header_value($user) . '>', [250]);
        smtp_command($sock, 'RCPT TO:<' . clean_header_value($to) . '>', [250, 251]);
        smtp_command($sock, 'DATA', [354]);

        $safeSubject = '=?UTF-8?B?' . base64_encode(clean_header_value($subject)) . '?=';
        $headers = [
            'From: OpenGate Overseas Portal <' . clean_header_value($user) . '>',
            'To: <' . clean_header_value($to) . '>',
            'Subject: ' . $safeSubject,
            'Date: ' . date('r'),
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: 8bit',
        ];
        if ($replyTo !== '' && is_valid_email($replyTo)) {
            $headers[] = 'Reply-To: <' . clean_header_value($replyTo) . '>';
        }
        $normalizedBody = str_replace(["\r\n", "\r"], "\n", $body);
        $normalizedBody = preg_replace('/^\./m', '..', $normalizedBody);
        $msg = implode("\r\n", $headers) . "\r\n\r\n" . str_replace("\n", "\r\n", (string)$normalizedBody) . "\r\n.";
        smtp_command($sock, $msg, [250]);
        @fwrite($sock, "QUIT\r\n");
    } finally {
        fclose($sock);
    }
}

function dispatch_lead_notification(string $subject, string $body, string $replyTo = ''): array {
    $cfg = load_admin_config();
    if (empty($cfg['notify_enabled'])) {
        return ['sent' => false, 'detail' => 'Notifications disabled'];
    }
    $to = clean_header_value((string)($cfg['notify_email'] ?? 'info@opengateoverseas.it'));
    if (!is_valid_email($to)) {
        return ['sent' => false, 'detail' => 'Invalid notification email'];
    }

    $cleanSubject = clean_header_value($subject);
    if (!empty($cfg['smtp_enabled']) && !empty($cfg['smtp_pass'])) {
        try {
            smtp_send_ssl($cfg, $to, $cleanSubject, $body, $replyTo);
            log_mail_event($to, $cleanSubject, 'smtp', true, 'Delivered via SMTP');
            return ['sent' => true, 'detail' => 'Delivered via authenticated SMTP'];
        } catch (Throwable $e) {
            log_mail_event($to, $cleanSubject, 'smtp', false, $e->getMessage());
            // Fall through to native PHP mail()
        }
    }

    $sender = is_valid_email((string)($cfg['smtp_user'] ?? ''))
        ? clean_header_value((string)$cfg['smtp_user'])
        : 'info@opengateoverseas.it';
    $headers = [
        "From: OpenGate Overseas Portal <{$sender}>",
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'X-Mailer: OpenGatePortal/1.0',
    ];
    if ($replyTo !== '' && is_valid_email($replyTo)) {
        $headers[] = 'Reply-To: ' . clean_header_value($replyTo);
    }
    $encodedSubject = '=?UTF-8?B?' . base64_encode($cleanSubject) . '?=';
    $ok = @mail($to, $encodedSubject, $body, implode("\r\n", $headers), "-f{$sender}");
    $detail = $ok ? "Dispatched via PHP mail() (-f{$sender})" : 'PHP mail() returned false';
    log_mail_event($to, $cleanSubject, 'php_mail', (bool)$ok, $detail);
    return ['sent' => (bool)$ok, 'detail' => $detail];
}

// ---------------------------------------------------------------------------
// Helpers & Eligibility Engine
// ---------------------------------------------------------------------------

function make_code(string $prefix): string {
    try {
        $hex = strtoupper(bin2hex(random_bytes(3)));
    } catch (Throwable $e) {
        $hex = strtoupper(substr(md5(uniqid('', true)), 0, 6));
    }
    return $prefix . '-' . $hex;
}

function utc_now(): string {
    return gmdate('Y-m-d\TH:i:s\Z');
}

function is_valid_email(string $email): bool {
    return (bool)preg_match('/^[^@\s]+@[^@\s]+\.[^@\s]+$/', $email);
}

function read_json_body(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '' || strlen($raw) > 1000000) {
        throw new InvalidArgumentException('Invalid or empty request body');
    }
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        throw new InvalidArgumentException('JSON object expected');
    }
    return $data;
}

function load_visa_checklists(): array {
    $path = __DIR__ . '/data/visa-checklists.json';
    if (!is_file($path)) {
        return [];
    }
    $raw = file_get_contents($path);
    if ($raw === false) {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function get_visa_checklist(string $countryKey): array {
    $checklists = load_visa_checklists();
    $key = strtolower(trim($countryKey !== '' ? $countryKey : 'it'));
    if (isset($checklists[$key])) {
        return $checklists[$key];
    }
    return $checklists['it'] ?? [
        'country' => 'Italy',
        'code' => 'IT-NATD-2025',
        'processing_window' => '3-6 Weeks',
        'steps' => [],
    ];
}

function parse_gpa_to_4_scale(string $gpaRaw): float {
    $txt = strtolower(trim($gpaRaw));
    if (!preg_match_all('/\d+(?:\.\d+)?/', $txt, $matches) || empty($matches[0])) {
        return 3.3;
    }
    $val = (float)$matches[0][0];
    if (strpos($txt, '%') !== false || $val > 10.5) {
        $pct = min(max($val, 40.0), 100.0);
        return round(2.0 + (($pct - 50.0) / 50.0) * 2.0, 2);
    }
    if (strpos($txt, '/10') !== false || $val > 4.3) {
        $cgpa10 = min(max($val, 4.0), 10.0);
        return round(($cgpa10 / 10.0) * 4.0, 2);
    }
    return round(min(max($val, 1.5), 4.0), 2);
}

function parse_english_to_ielts(string $engRaw): float {
    $txt = strtolower(trim($engRaw));
    if (!preg_match_all('/\d+(?:\.\d+)?/', $txt, $matches) || empty($matches[0])) {
        return 7.0;
    }
    $val = (float)$matches[0][0];
    if ($val > 10.0) {
        if ($val <= 120.0) {
            if ($val >= 110.0) return 8.0;
            if ($val >= 100.0) return 7.5;
            if ($val >= 90.0) return 7.0;
            return 6.5;
        }
        return 7.0;
    }
    return round(min(max($val, 5.0), 9.0), 1);
}

function normalize_country_filter(string $targetCountry): string {
    $txt = strtolower($targetCountry);
    $map = [
        'Italy' => ['italy', 'ita', 'polimi', 'bologna', 'sapienza', 'polito', 'dsu', 'universitaly', 'milan', 'rome', 'turin'],
        'Germany' => ['germany', 'ger', 'public', 'tu9', 'tum', 'aachen', 'berlin', 'munich', 'aps', 'sperrkonto'],
        'Austria' => ['austria', 'aut', 'vienna', 'wien', 'tu wien', 'wu vienna', 'graz', 'innsbruck', 'salzburg'],
        'Netherlands' => ['netherlands', 'dutch', 'delft', 'amsterdam', 'eindhoven', 'holland'],
        'France' => ['france', 'paris', 'sorbonne', 'hec', 'campus france', 'lyon'],
        'Ireland' => ['ireland', 'ire', 'dublin', 'trinity', 'ucd'],
        'UK' => ['uk', 'united kingdom', 'britain', 'russell', 'london', 'oxford', 'cambridge'],
        'USA' => ['usa', 'united states', 'us', 'america', 'tier-1', 'mit', 'harvard'],
        'Canada' => ['canada', 'u15', 'can', 'toronto', 'vancouver'],
        'Australia' => ['australia', 'aus', 'group of eight', 'go8', 'melbourne', 'sydney'],
        'Singapore' => ['singapore', 'sg', 'nus', 'ntu'],
    ];
    foreach ($map as $code => $keywords) {
        foreach ($keywords as $kw) {
            if (strpos($txt, $kw) !== false) {
                return $code;
            }
        }
    }
    return 'ALL';
}

function normalize_level_filter(string $studyLevel): string {
    $txt = strtolower($studyLevel);
    if (strpos($txt, 'phd') !== false || strpos($txt, 'doctor') !== false) return 'PhD';
    if (strpos($txt, 'mba') !== false) return 'MBA';
    if (strpos($txt, 'bachelor') !== false || strpos($txt, 'ug') !== false) return 'Bachelors';
    if (strpos($txt, 'master') !== false || strpos($txt, 'pg') !== false || strpos($txt, 'msc') !== false || strpos($txt, 'ms') !== false) {
        return 'Masters';
    }
    return 'ALL';
}

function evaluate_eligibility(
    string $mode,
    string $gpaRaw,
    string $englishScore,
    string $studyLevel,
    string $targetCountry,
    string $testStatus = 'Taken GRE/GMAT'
): array {
    $gpa4 = parse_gpa_to_4_scale($gpaRaw);
    $ielts = parse_english_to_ielts($englishScore);
    $countryCode = normalize_country_filter($targetCountry);
    $levelCode = normalize_level_filter($studyLevel);

    $allPrograms = store_get_programs($mode);
    $rows = array_values(array_filter($allPrograms, function (array $r) use ($countryCode, $levelCode): bool {
        if ($countryCode !== 'ALL' && ($r['country'] ?? '') !== $countryCode) {
            return false;
        }
        if ($levelCode !== 'ALL' && ($r['degree_level'] ?? '') !== $levelCode) {
            return false;
        }
        return true;
    }));

    if (empty($rows) && $countryCode !== 'ALL') {
        $rows = array_values(array_filter($allPrograms, function (array $r) use ($countryCode): bool {
            return ($r['country'] ?? '') === $countryCode;
        }));
    }
    if (empty($rows)) {
        $rows = $allPrograms;
    }

    $scored = [];
    $bonus = strpos(strtolower($testStatus), 'taken') !== false ? 4 : 0;

    foreach ($rows as $r) {
        $gpaDelta = ($gpa4 - (float)$r['min_gpa']) * 24.0;
        $engDelta = ($ielts - (float)$r['min_ielts']) * 6.0;
        $qsRank = (int)$r['qs_rank'];
        $selectivityPenalty = $qsRank <= 10 ? 12 : ($qsRank <= 30 ? 6 : 0);
        $base = 78.0 + $gpaDelta + $engDelta + $bonus - $selectivityPenalty;
        $prob = (int)max(38, min(96, round($base)));
        $tier = $prob >= 84 ? 'Safety' : ($prob >= 70 ? 'Target' : 'Ambitious');
        $scored[] = [
            'id' => $r['id'],
            'university' => $r['university'],
            'degree_title' => $r['degree_title'],
            'country' => $r['country'],
            'tuition_display' => $r['tuition_display'],
            'rank_badge' => $r['rank_badge'],
            'match_probability' => $prob,
            'tier' => $tier,
        ];
    }

    usort($scored, function (array $a, array $b): int {
        if ($a['match_probability'] !== $b['match_probability']) {
            return $b['match_probability'] <=> $a['match_probability'];
        }
        return strcmp($a['university'], $b['university']);
    });

    $overallScore = (int)max(
        58,
        min(98, round(68.0 + ($gpa4 - 3.0) * 20.0 + ($ielts - 6.5) * 6.0 + $bonus))
    );

    if (in_array($countryCode, ['Italy', 'Germany', 'Austria', 'Netherlands', 'France', 'Ireland'], true)) {
        $scholarshipBand = $gpa4 >= 3.0
            ? 'DSU / DAAD / OeAD / Eiffel Tuition Waiver + Stipend Eligible'
            : 'Public University Rates (€0–€3.9k/yr) & Regional Aid Eligible';
    } else {
        if ($gpa4 >= 3.65) {
            $scholarshipBand = '$20,000 – $45,000+ Merit & RA/TA Eligible';
        } elseif ($gpa4 >= 3.25) {
            $scholarshipBand = '$10,000 – $25,000 Departmental Bursary Eligible';
        } else {
            $scholarshipBand = 'Tuition-Waiver / Public Track Recommended';
        }
    }

    $visaReadiness = ($ielts >= 6.5 && $gpa4 >= 3.0)
        ? 'HIGH CLEARANCE (97%+)'
        : 'BRIDGING ADVISABLE (Pre-Visa Solvency Audit)';

    $top5 = array_slice($scored, 0, 5);
    $ambitiousCount = 0;
    $targetCount = 0;
    $safetyCount = 0;
    foreach ($top5 as $item) {
        if ($item['tier'] === 'Ambitious') $ambitiousCount++;
        elseif ($item['tier'] === 'Target') $targetCount++;
        else $safetyCount++;
    }

    return [
        'normalized_gpa_4' => $gpa4,
        'normalized_ielts' => $ielts,
        'resolved_country' => $countryCode,
        'resolved_level' => $levelCode,
        'eligibility_score' => $overallScore,
        'scholarship_band' => $scholarshipBand,
        'visa_readiness' => $visaReadiness,
        'matched_programs' => $top5,
        'advisory_note' => "Profile calibrated at {$gpa4}/4.0 GPA equivalence and {$ielts} IELTS band. Recommended shortlist balances {$ambitiousCount} Ambitious, {$targetCount} Target, and {$safetyCount} Safety tier matches.",
    ];
}

// ---------------------------------------------------------------------------
// Zero-Dependency PDF 1.4 Generator (Parity with pdf_utils.py)
// ---------------------------------------------------------------------------

function read_jpeg_logo(): ?array {
    $logoPath = __DIR__ . '/assets/images/opengate-logo.jpg';
    if (!is_file($logoPath)) {
        return null;
    }
    $data = file_get_contents($logoPath);
    if ($data === false || substr($data, 0, 2) !== "\xff\xd8") {
        return null;
    }
    $width = 1024;
    $height = 1024;
    $i = 2;
    $n = strlen($data);
    while ($i + 9 < $n) {
        if (ord($data[$i]) !== 0xFF) {
            break;
        }
        $marker = ord($data[$i + 1]);
        if ($marker === 0xC0 || $marker === 0xC1 || $marker === 0xC2) {
            $unpacked = unpack('nheight/nwidth', substr($data, $i + 5, 4));
            if ($unpacked !== false) {
                $height = (int)$unpacked['height'];
                $width = (int)$unpacked['width'];
            }
            break;
        }
        if ($marker === 0xD8 || $marker === 0xD9 || $marker === 0x01 || ($marker >= 0xD0 && $marker <= 0xD7)) {
            $i += 2;
            continue;
        }
        $seg = unpack('nlen', substr($data, $i + 2, 2));
        if ($seg === false) {
            break;
        }
        $i += 2 + (int)$seg['len'];
    }
    return [$data, $width, $height];
}

function pdf_escape(string $text): string {
    $replacements = [
        "\u{2014}" => '--',
        "\u{2013}" => '-',
        "\u{2018}" => "'",
        "\u{2019}" => "'",
        "\u{201c}" => '"',
        "\u{201d}" => '"',
        "\u{2022}" => '*',
        "\u{2192}" => '->',
        "\u{00a3}" => 'GBP ',
        "\u{20ac}" => 'EUR ',
        "\u{00fc}" => 'u',
        "\u{00e4}" => 'a',
        "\u{00f6}" => 'o',
        "\u{00c9}" => 'E',
        "\u{00e9}" => 'e',
        "\u{2248}" => '~',
    ];
    $text = strtr($text, $replacements);
    $len = strlen($text);
    $ascii = '';
    for ($i = 0; $i < $len; $i++) {
        $ord = ord($text[$i]);
        if ($ord >= 32 && $ord <= 126) {
            $ascii .= $text[$i];
        } elseif ($ord < 128) {
            $ascii .= ' ';
        }
    }
    return str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $ascii);
}

function wrap_lines(string $text, int $width = 86): array {
    $words = preg_split('/\s+/', trim($text));
    if (empty($words) || ($words[0] === '' && count($words) === 1)) {
        return [''];
    }
    $lines = [];
    $current = $words[0];
    $total = count($words);
    for ($i = 1; $i < $total; $i++) {
        $w = $words[$i];
        if (strlen($current) + 1 + strlen($w) <= $width) {
            $current .= ' ' . $w;
        } else {
            $lines[] = $current;
            $current = $w;
        }
    }
    $lines[] = $current;
    return $lines;
}

function build_checklist_pdf(string $title, string $subtitle, array $sections, string $refCode): string {
    $pageW = 612;
    $pageH = 792;
    $marginX = 48;
    $pagesOps = [];
    $logoInfo = read_jpeg_logo();

    $newPage = function () use ($pageW, $pageH, $marginX, $logoInfo, $refCode): array {
        $barW = $pageW - 2 * $marginX;
        $ops = [
            "0.051 0.067 0.090 rg {$marginX} " . ($pageH - 80) . " {$barW} 42 re f",
            "0.788 0.231 0.169 rg {$marginX} " . ($pageH - 84) . " {$barW} 4 re f",
        ];
        if ($logoInfo !== null) {
            $ops[] = '1 1 1 rg ' . ($marginX + 6) . ' ' . ($pageH - 76) . ' 34 34 re f';
            $ops[] = 'q 32 0 0 32 ' . ($marginX + 7) . ' ' . ($pageH - 75) . ' cm /Im1 Do Q';
            $ops[] = 'BT /F2 11.5 Tf 1 1 1 rg ' . ($marginX + 48) . ' ' . ($pageH - 56) . ' Td (' . pdf_escape('OPENGATE OVERSEAS — ADMISSIONS & VISA CHECKLIST') . ') Tj ET';
            $ops[] = 'BT /F1 8 Tf 0.82 0.85 0.90 rg ' . ($marginX + 48) . ' ' . ($pageH - 69) . ' Td (' . pdf_escape('Italy, Germany, Austria, Canada, Europe & Global Advisory') . ') Tj ET';
        } else {
            $ops[] = 'BT /F2 11.5 Tf 1 1 1 rg ' . ($marginX + 12) . ' ' . ($pageH - 56) . ' Td (' . pdf_escape('OPENGATE OVERSEAS — ADMISSIONS & VISA CHECKLIST') . ') Tj ET';
            $ops[] = 'BT /F1 8 Tf 0.82 0.85 0.90 rg ' . ($marginX + 12) . ' ' . ($pageH - 69) . ' Td (' . pdf_escape('Italy, Germany, Austria, Canada, Europe & Global Advisory') . ') Tj ET';
        }
        $ops[] = 'BT /F1 8.5 Tf 0.95 0.95 0.95 rg ' . ($pageW - $marginX - 128) . ' ' . ($pageH - 62) . ' Td (' . pdf_escape('REF: ' . $refCode) . ') Tj ET';
        return [$ops, $pageH - 114];
    };

    [$ops, $y] = $newPage();

    $ops[] = "BT /F2 17 Tf 0.051 0.067 0.090 rg {$marginX} {$y} Td (" . pdf_escape(strtoupper($title)) . ') Tj ET';
    $y -= 20;
    foreach (wrap_lines($subtitle, 88) as $line) {
        $ops[] = "BT /F1 10 Tf 0.29 0.29 0.29 rg {$marginX} {$y} Td (" . pdf_escape($line) . ') Tj ET';
        $y -= 14;
    }
    $ops[] = "0.051 0.067 0.090 RG 1.5 w {$marginX} " . ($y - 2) . ' m ' . ($pageW - $marginX) . ' ' . ($y - 2) . ' l S';
    $y -= 22;

    $barW = $pageW - 2 * $marginX;
    foreach ($sections as $sec) {
        [$heading, $items] = $sec;
        if ($y < 120) {
            $pagesOps[] = $ops;
            [$ops, $y] = $newPage();
        }
        $ops[] = "0.93 0.91 0.88 rg {$marginX} " . ($y - 4) . " {$barW} 18 re f";
        $ops[] = "0.788 0.231 0.169 rg {$marginX} " . ($y - 4) . ' 5 18 re f';
        $ops[] = 'BT /F2 10 Tf 0.051 0.067 0.090 rg ' . ($marginX + 12) . ' ' . ($y + 1) . ' Td (' . pdf_escape(strtoupper($heading)) . ') Tj ET';
        $y -= 22;

        foreach ($items as $item) {
            $wrapped = wrap_lines((string)$item, 80);
            $needed = count($wrapped) * 13 + 6;
            if ($y - $needed < 68) {
                $pagesOps[] = $ops;
                [$ops, $y] = $newPage();
            }
            $ops[] = '0.102 0.102 0.102 RG 1 w ' . ($marginX + 4) . ' ' . ($y - 1) . ' 8 8 re S';
            foreach ($wrapped as $line) {
                $xPos = $marginX + 20;
                $ops[] = "BT /F1 9.5 Tf 0.102 0.102 0.102 rg {$xPos} {$y} Td (" . pdf_escape($line) . ') Tj ET';
                $y -= 13;
            }
            $y -= 4;
        }
        $y -= 8;
    }

    $ops[] = "0.102 0.102 0.102 RG 1 w {$marginX} 46 m " . ($pageW - $marginX) . ' 46 l S';
    $footerTxt = 'Generated by OpenGate Overseas — Education & Visa Advisory | ' . gmdate('Y-m-d H:i') . ' UTC';
    $ops[] = "BT /F1 8 Tf 0.35 0.35 0.35 rg {$marginX} 32 Td (" . pdf_escape($footerTxt) . ') Tj ET';
    $pagesOps[] = $ops;

    $objects = [];
    $firstPageObjId = $logoInfo !== null ? 6 : 5;
    $numPages = count($pagesOps);
    $pageObjIds = [];
    for ($i = 0; $i < $numPages; $i++) {
        $pageObjIds[] = $firstPageObjId + $i * 2;
    }

    $objects[] = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
    $kids = implode(' ', array_map(function ($pid) {
        return "{$pid} 0 R";
    }, $pageObjIds));
    $objects[] = "2 0 obj\n<< /Type /Pages /Kids [{$kids}] /Count {$numPages} >>\nendobj\n";
    $objects[] = "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n";
    $objects[] = "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n";

    if ($logoInfo !== null) {
        [$logoBytes, $logoW, $logoH] = $logoInfo;
        $objects[] = "5 0 obj\n<< /Type /XObject /Subtype /Image /Width {$logoW} /Height {$logoH} "
            . "/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " . strlen($logoBytes) . " >>\n"
            . "stream\n" . $logoBytes . "\nendstream\nendobj\n";
    }

    $xobjDict = $logoInfo !== null ? ' /XObject << /Im1 5 0 R >>' : '';
    foreach ($pagesOps as $i => $pOps) {
        $pageId = $firstPageObjId + $i * 2;
        $contentId = $pageId + 1;
        $streamData = implode("\n", $pOps);
        $objects[] = "{$pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {$pageW} {$pageH}] "
            . "/Resources << /Font << /F1 3 0 R /F2 4 0 R >>{$xobjDict} >> /Contents {$contentId} 0 R >>\nendobj\n";
        $objects[] = "{$contentId} 0 obj\n<< /Length " . strlen($streamData) . " >>\nstream\n{$streamData}\nendstream\nendobj\n";
    }

    $out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
    $offsets = [0];
    foreach ($objects as $obj) {
        $offsets[] = strlen($out);
        $out .= $obj;
    }

    $xrefPos = strlen($out);
    $count = count($offsets);
    $out .= "xref\n0 {$count}\n0000000000 65535 f \n";
    for ($i = 1; $i < $count; $i++) {
        $out .= sprintf("%010d 00000 n \n", $offsets[$i]);
    }
    $out .= "trailer\n<< /Size {$count} /Root 1 0 R >>\nstartxref\n{$xrefPos}\n%%EOF\n";

    return $out;
}

function build_consultation_ics(array $booking): string {
    $nowTs = time();
    $dateLabel = strtoupper((string)($booking['preferred_date'] ?? ''));
    $dayOffset = 0;
    if (strpos($dateLabel, 'TOMORROW') !== false) $dayOffset = 1;
    elseif (strpos($dateLabel, 'FRIDAY') !== false) $dayOffset = 2;
    elseif (strpos($dateLabel, 'SATURDAY') !== false) $dayOffset = 3;
    elseif (strpos($dateLabel, 'NEXT') !== false) $dayOffset = 4;

    $timeLabel = trim((string)($booking['preferred_time'] ?? '03:30 PM'));
    $hour = 15;
    $minute = 30;
    if (preg_match('/(\d{1,2}):(\d{2})\s*(AM|PM)/i', $timeLabel, $m)) {
        $hour = (int)$m[1];
        $minute = (int)$m[2];
        $ampm = strtoupper($m[3]);
        if ($ampm === 'PM' && $hour !== 12) $hour += 12;
        elseif ($ampm === 'AM' && $hour === 12) $hour = 0;
    }

    $baseDay = gmdate('Y-m-d', $nowTs + $dayOffset * 86400);
    $startTs = strtotime(sprintf('%s %02d:%02d:00 UTC', $baseDay, $hour, $minute));
    $endTs = $startTs + 45 * 60;

    $code = (string)($booking['confirmation_code'] ?? 'OPG');
    $uid = $code . '@opengate.edu';
    $summary = "OpenGate Overseas 1-on-1 Admissions Strategy Consultation ({$code})";
    $desc = 'Candidate: ' . ($booking['full_name'] ?? '') . '\\n'
        . 'Advisor: ' . ($booking['counselor_name'] ?? 'OpenGate Overseas Advisory Team') . '\\n'
        . 'Targets: ' . ($booking['countries'] ?? '') . ' | Intake: ' . ($booking['intake'] ?? '') . '\\n'
        . 'Format: ' . ($booking['counseling_mode'] ?? 'Virtual (Google Meet)') . '\\n'
        . 'Deliverables: 5-8 Curated Matches, Scholarship Matrix (DSU/DAAD/Merit), Visa Solvency Checklist.';
    $modeLower = strtolower((string)($booking['counseling_mode'] ?? ''));
    $location = strpos($modeLower, 'inperson') === false
        ? 'Google Meet (Link dispatched via OpenGate Overseas Advisory Desk)'
        : 'OpenGate Overseas Regional Advisory Hub';

    return implode("\r\n", [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//OpenGate Overseas//Consultation Dispatch//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'BEGIN:VEVENT',
        'UID:' . $uid,
        'DTSTAMP:' . gmdate('Ymd\THis\Z', $nowTs),
        'DTSTART:' . gmdate('Ymd\THis\Z', $startTs),
        'DTEND:' . gmdate('Ymd\THis\Z', $endTs),
        'SUMMARY:' . $summary,
        'DESCRIPTION:' . $desc,
        'LOCATION:' . $location,
        'STATUS:CONFIRMED',
        'END:VEVENT',
        'END:VCALENDAR',
        '',
    ]);
}

// ---------------------------------------------------------------------------
// Request Routing
// ---------------------------------------------------------------------------

try {
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    $rawRoute = $_GET['route'] ?? ($_SERVER['PATH_INFO'] ?? '');
    if ($rawRoute === '' && isset($_SERVER['REQUEST_URI'])) {
        $uriPath = (string)parse_url((string)$_SERVER['REQUEST_URI'], PHP_URL_PATH);
        if (strpos($uriPath, '/api.php/') === 0) {
            $rawRoute = substr($uriPath, 9);
        } elseif (strpos($uriPath, '/api/') === 0) {
            $rawRoute = substr($uriPath, 5);
        } elseif ($uriPath === '/api' || $uriPath === '/api.php') {
            $rawRoute = '';
        }
    }
    $path = '/' . trim((string)$rawRoute, '/');
    $mode = detect_storage_mode();

    if ($method === 'GET') {
        if ($path === '/health') {
            $stats = store_get_stats($mode);
            send_json(200, [
                'status' => ($stats['curated_programs'] ?? 0) > 0 ? 'ok' : 'degraded',
                'service' => 'opengate.edu',
                'runtime' => 'php',
                'storage_mode' => $mode,
                'php' => PHP_VERSION,
                'curated_programs' => $stats['curated_programs'],
                'published_cases' => $stats['published_cases'],
                'writable' => is_writable(__DIR__ . '/data'),
            ]);
        }

        if ($path === '/stats') {
            send_json(200, store_get_stats($mode));
        }

        if ($path === '/destinations') {
            send_json(200, ['destinations' => store_get_destinations($mode)]);
        }

        if ($path === '/programs') {
            $q = strtolower(trim((string)($_GET['q'] ?? '')));
            $countriesRaw = (string)($_GET['country'] ?? '');
            $countries = array_values(array_filter(array_map(function ($c) {
                return strtolower(trim($c));
            }, explode(',', $countriesRaw))));
            $level = trim((string)($_GET['level'] ?? 'ALL'));
            $field = strtolower(trim((string)($_GET['field'] ?? '')));
            $intake = strtolower(trim((string)($_GET['intake'] ?? 'all')));
            $maxCost = (int)($_GET['max_cost'] ?? 70000);
            if ($maxCost <= 0) $maxCost = 70000;
            $tagsRaw = (string)($_GET['tags'] ?? '');
            $reqTags = array_values(array_filter(array_map(function ($t) {
                return strtolower(trim($t));
            }, explode(',', $tagsRaw))));
            $sortBy = strtolower(trim((string)($_GET['sort'] ?? 'rank')));

            $rows = store_get_programs($mode);
            $filtered = [];

            foreach ($rows as $r) {
                if (!empty($countries) && !in_array(strtolower($r['country']), $countries, true)) {
                    continue;
                }
                if (strtoupper($level) !== 'ALL' && strtolower($r['degree_level']) !== strtolower($level)) {
                    continue;
                }
                if ($field !== '' && strtolower($r['field']) !== $field) {
                    continue;
                }
                if ($intake !== 'all' && $intake !== '') {
                    if ($intake === 'rolling') {
                        if (strtolower($r['intake']) !== 'rolling' && strpos(strtolower($r['deadline_label']), 'rolling') === false) {
                            continue;
                        }
                    } elseif (strtolower($r['intake']) !== $intake) {
                        continue;
                    }
                }
                if ($maxCost < 70000 && $r['tuition_usd'] > $maxCost) {
                    continue;
                }
                if (!empty($reqTags)) {
                    $allMatch = true;
                    foreach ($reqTags as $t) {
                        if (!in_array($t, $r['tags'], true)) {
                            $allMatch = false;
                            break;
                        }
                    }
                    if (!$allMatch) continue;
                }
                if ($q !== '') {
                    $hay = strtolower(implode(' ', [
                        $r['university'],
                        $r['department'],
                        $r['degree_title'],
                        $r['country'],
                        $r['city'],
                        $r['field'],
                        $r['curriculum_summary'],
                        implode(' ', $r['feature_badges']),
                    ]));
                    if (strpos($hay, $q) === false) {
                        continue;
                    }
                }
                $filtered[] = $r;
            }

            usort($filtered, function (array $a, array $b) use ($sortBy): int {
                if ($sortBy === 'cost_asc') {
                    if ($a['tuition_usd'] !== $b['tuition_usd']) return $a['tuition_usd'] <=> $b['tuition_usd'];
                    return $a['qs_rank'] <=> $b['qs_rank'];
                }
                if ($sortBy === 'deadline') {
                    if ($a['deadline_days'] !== $b['deadline_days']) return $a['deadline_days'] <=> $b['deadline_days'];
                    return $a['qs_rank'] <=> $b['qs_rank'];
                }
                if ($sortBy === 'work_years') {
                    if ($a['work_years'] !== $b['work_years']) return $b['work_years'] <=> $a['work_years'];
                    return $a['qs_rank'] <=> $b['qs_rank'];
                }
                if ($a['qs_rank'] !== $b['qs_rank']) return $a['qs_rank'] <=> $b['qs_rank'];
                return $a['tuition_usd'] <=> $b['tuition_usd'];
            });

            send_json(200, ['programs' => $filtered, 'total' => count($filtered)]);
        }

        if (strpos($path, '/programs/') === 0) {
            $progId = urldecode(substr($path, strlen('/programs/')));
            $row = store_get_program($mode, $progId);
            if ($row === null) {
                send_json(404, ['error' => 'Program not found']);
            }
            send_json(200, ['program' => $row]);
        }

        if ($path === '/cases') {
            $dest = strtolower(trim((string)($_GET['destination'] ?? 'all')));
            $deg = strtolower(trim((string)($_GET['degree'] ?? 'all')));
            $q = strtolower(trim((string)($_GET['q'] ?? '')));

            $rows = array_values(array_filter(store_get_cases($mode), function (array $r) use ($dest, $deg, $q): bool {
                if ($dest !== '' && $dest !== 'all' && strtolower((string)($r['destination'] ?? '')) !== $dest) {
                    return false;
                }
                if ($deg !== '' && $deg !== 'all' && strtolower((string)($r['degree_level'] ?? '')) !== $deg) {
                    return false;
                }
                if ($q !== '') {
                    return strpos(strtolower($r['student_name']), $q) !== false
                        || strpos(strtolower($r['university']), $q) !== false
                        || strpos(strtolower($r['degree_name']), $q) !== false
                        || strpos(strtolower($r['quote']), $q) !== false;
                }
                return true;
            }));

            send_json(200, ['cases' => $rows]);
        }

        if (preg_match('#^/cases/([^/]+)/pdf$#', $path, $m)) {
            $caseId = urldecode($m[1]);
            $c = store_get_case($mode, $caseId);
            if ($c === null) {
                send_json(404, ['error' => 'Case study not found']);
            }

            $sections = [
                [
                    'Candidate Baseline Profile',
                    [
                        "Candidate: {$c['student_name']} | Mentor: {$c['mentor']}",
                        "Academic Background: {$c['previous_bg']}",
                        "Test Credentials: {$c['test_metric']}",
                    ],
                ],
                [
                    'Admitted Institution & Funding',
                    [
                        "University: {$c['university']} ({$c['dest_label']})",
                        "Degree Program: {$c['degree_name']}",
                        "Funding / Scholarship: {$c['scholarship_badge']}",
                        "Visa Turnaround: {$c['visa_turnaround']}",
                    ],
                ],
                [
                    'Forensic Strategy Audit',
                    [
                        "Initial Risk: {$c['audit_before']}",
                        "OpenGate Intervention: {$c['audit_pivot']}",
                        "Verified Outcome: {$c['audit_outcome']}",
                    ],
                ],
                ['Candidate Testimony', [$c['quote']]],
            ];

            $pdfBytes = build_checklist_pdf(
                "Case Audit Dossier: {$c['student_name']}",
                "Verified Admissions & Visa Placement Record // {$c['university']}",
                $sections,
                $c['ref_code']
            );
            send_bytes(200, $pdfBytes, 'application/pdf', "opengate-case-{$caseId}.pdf");
        }

        if (strpos($path, '/cases/') === 0) {
            $caseId = urldecode(substr($path, strlen('/cases/')));
            $row = store_get_case($mode, $caseId);
            if ($row === null) {
                send_json(404, ['error' => 'Case study not found']);
            }
            send_json(200, ['case' => $row]);
        }

        if (preg_match('#^/visa-checklists/([^/]+)/pdf$#', $path, $m)) {
            $country = urldecode($m[1]);
            $checklist = get_visa_checklist($country);
            $sections = [];
            foreach ($checklist['steps'] ?? [] as $s) {
                $items = [$s['detail_desc']];
                foreach ($s['docs'] ?? [] as $d) {
                    $items[] = 'Required: ' . $d;
                }
                $sections[] = ["Stage 0{$s['step']}: {$s['label']} ({$s['status']})", $items];
            }
            $pdfBytes = build_checklist_pdf(
                'Visa Clearance Protocol: ' . ($checklist['country'] ?? 'Italy'),
                'Processing Window: ' . ($checklist['processing_window'] ?? '') . ' | OpenGate Student Visa Checklist',
                $sections,
                (string)($checklist['code'] ?? 'OPG-VISA')
            );
            $safeCountry = strtolower($country);
            send_bytes(200, $pdfBytes, 'application/pdf', "opengate-visa-checklist-{$safeCountry}.pdf");
        }

        if (strpos($path, '/visa-checklists/') === 0) {
            $country = urldecode(substr($path, strlen('/visa-checklists/')));
            send_json(200, ['checklist' => get_visa_checklist($country)]);
        }

        if (preg_match('#^/consultations/([^/]+)/ics$#', $path, $m)) {
            $code = urldecode($m[1]);
            $row = store_get_consultation($mode, $code);
            if ($row === null) {
                send_json(404, ['error' => 'Consultation not found']);
            }
            $ics = build_consultation_ics($row);
            send_bytes(200, $ics, 'text/calendar; charset=utf-8', "opengate-consultation-{$code}.ics");
        }

        if (strpos($path, '/consultations/') === 0) {
            $code = urldecode(substr($path, strlen('/consultations/')));
            $row = store_get_consultation($mode, $code);
            if ($row === null) {
                send_json(404, ['error' => 'Consultation not found']);
            }
            send_json(200, ['consultation' => $row]);
        }

        if ($path === '/admin/session') {
            $cfg = load_admin_config();
            $setupRequired = empty($cfg['password_hash']);
            $authed = !$setupRequired && is_admin_authenticated($cfg);
            if (!$authed) {
                send_json(200, [
                    'authenticated' => false,
                    'setup_required' => $setupRequired,
                ]);
            }
            send_json(200, [
                'authenticated' => true,
                'setup_required' => false,
                'notify_email' => $cfg['notify_email'],
                'notify_enabled' => (bool)$cfg['notify_enabled'],
                'smtp_enabled' => (bool)$cfg['smtp_enabled'],
                'smtp_host' => $cfg['smtp_host'],
                'smtp_port' => (int)$cfg['smtp_port'],
                'smtp_user' => $cfg['smtp_user'],
                'has_smtp_pass' => !empty($cfg['smtp_pass']),
                'storage_mode' => $mode,
            ]);
        }

        if ($path === '/admin/leads') {
            $cfg = load_admin_config();
            if (!is_admin_authenticated($cfg)) {
                send_json(401, ['error' => 'Authentication required']);
            }
            $data = store_get_all_submissions($mode);
            $data['mail_log'] = read_mail_log();
            $data['storage_mode'] = $mode;
            send_json(200, $data);
        }

        send_json(404, ['error' => 'Endpoint not found']);
    }

    if ($method === 'POST') {
        try {
            $data = read_json_body();
        } catch (InvalidArgumentException $e) {
            send_json(400, ['error' => $e->getMessage()]);
        }

        if ($path === '/assessments') {
            $fullName = trim((string)($data['full_name'] ?? '')) ?: 'Prospective Scholar';
            $email = trim((string)($data['email'] ?? ''));
            $gpaRaw = trim((string)($data['gpa_raw'] ?? '')) ?: '3.5';
            $englishScore = trim((string)($data['english_score'] ?? '')) ?: 'IELTS 7.0';
            $studyLevel = trim((string)($data['study_level'] ?? '')) ?: 'Masters';
            $targetCountry = trim((string)($data['target_country'] ?? '')) ?: 'Italy';
            $testStatus = trim((string)($data['test_status'] ?? '')) ?: 'Taken GRE/GMAT';
            $sourceForm = trim((string)($data['source_form'] ?? '')) ?: 'eligibility_index';

            if ($email !== '' && !is_valid_email($email)) {
                send_json(400, ['error' => 'Please enter a valid email address.']);
            }
            if ($sourceForm === 'quick_appraisal' && ($email === '' || strlen($fullName) < 2)) {
                send_json(400, ['error' => 'Full name and valid email address are required.']);
            }

            $report = evaluate_eligibility($mode, $gpaRaw, $englishScore, $studyLevel, $targetCountry, $testStatus);
            $ref = make_code('OPG-AUD');

            store_insert_assessment($mode, [
                'reference_code' => $ref,
                'source_form' => $sourceForm,
                'full_name' => $fullName,
                'email' => $email !== '' ? $email : 'anonymous@diagnostic.local',
                'gpa_raw' => $gpaRaw,
                'english_score' => $englishScore,
                'study_level' => $studyLevel,
                'target_country' => $targetCountry,
                'test_status' => $testStatus,
                'eligibility_score' => $report['eligibility_score'],
                'result_json' => json_encode($report, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                'created_at' => utc_now(),
            ]);

            if ($sourceForm === 'quick_appraisal' || ($email !== '' && $email !== 'anonymous@diagnostic.local')) {
                dispatch_lead_notification(
                    "[OpenGate Appraisal] {$ref} — {$fullName} ({$targetCountry})",
                    "New Profile Appraisal submitted on OpenGate Overseas:\n\n"
                    . "Reference: {$ref}\n"
                    . "Form: {$sourceForm}\n"
                    . "Student: {$fullName}\n"
                    . "Email: {$email}\n"
                    . "Target Country: {$targetCountry} ({$studyLevel})\n"
                    . "GPA / Score: {$gpaRaw} | English: {$englishScore} | Test: {$testStatus}\n"
                    . "Eligibility Index: {$report['eligibility_score']}/100\n"
                    . "Scholarship Band: {$report['scholarship_band']}\n\n"
                    . "View all leads at: https://opengateoverseas.it/admin\n",
                    $email
                );
            }

            send_json(201, [
                'reference_code' => $ref,
                'full_name' => $fullName,
                'report' => $report,
            ]);
        }

        if ($path === '/consultations') {
            $fullName = trim((string)($data['full_name'] ?? ''));
            $email = trim((string)($data['email'] ?? ''));
            $phone = trim((string)($data['phone'] ?? ''));
            if (strlen($fullName) < 2 || !is_valid_email($email) || strlen($phone) < 6) {
                send_json(400, ['error' => 'Please provide your full name, valid email address, and direct phone number.']);
            }

            $countries = $data['countries'] ?? ['Italy'];
            $countriesStr = is_array($countries)
                ? implode(', ', array_filter(array_map('trim', array_map('strval', $countries))))
                : trim((string)$countries);

            $tests = $data['test_statuses'] ?? ['None Yet'];
            $testsStr = is_array($tests)
                ? implode(', ', array_filter(array_map('trim', array_map('strval', $tests))))
                : trim((string)$tests);

            $counselorName = trim((string)($data['counselor_name'] ?? '')) ?: 'First Available Advisor';
            $code = make_code('OPG');
            $preferredDate = trim((string)($data['preferred_date'] ?? 'TODAY • MAY 15'));
            $preferredTime = trim((string)($data['preferred_time'] ?? '03:30 PM'));
            $counselingMode = trim((string)($data['counseling_mode'] ?? 'Virtual (Zoom / Google Meet)'));
            $intakeVal = trim((string)($data['intake'] ?? 'Fall 2027'));
            $eduLevel = trim((string)($data['education_level'] ?? 'Undergraduate Degree'));
            $targetDegree = trim((string)($data['target_degree'] ?? 'Masters'));
            $gpaRawVal = trim((string)($data['gpa_raw'] ?? 'Pending'));
            $dial = trim((string)($data['country_dial'] ?? '+1'));
            $cityVal = trim((string)($data['city'] ?? ''));
            $notesVal = trim((string)($data['notes'] ?? ''));

            store_insert_consultation($mode, [
                'confirmation_code' => $code,
                'countries' => $countriesStr ?: 'Italy',
                'intake' => $intakeVal,
                'counseling_mode' => $counselingMode,
                'education_level' => $eduLevel,
                'target_degree' => $targetDegree,
                'gpa_raw' => $gpaRawVal,
                'test_statuses' => $testsStr ?: 'None Yet',
                'preferred_date' => $preferredDate,
                'preferred_time' => $preferredTime,
                'full_name' => $fullName,
                'email' => $email,
                'country_dial' => $dial,
                'phone' => $phone,
                'city' => $cityVal,
                'counselor_name' => $counselorName,
                'notes' => $notesVal,
                'created_at' => utc_now(),
            ]);

            dispatch_lead_notification(
                "[OpenGate Booking] {$code} — {$fullName} ({$countriesStr})",
                "New 1-on-1 Consultation Booking confirmed:\n\n"
                . "Confirmation Code: {$code}\n"
                . "Student: {$fullName}\n"
                . "Email: {$email}\n"
                . "Phone: {$dial} {$phone}\n"
                . "City: {$cityVal}\n"
                . "Slot: {$preferredDate} at {$preferredTime}\n"
                . "Format: {$counselingMode}\n"
                . "Advisor: {$counselorName}\n"
                . "Targets: " . ($countriesStr ?: 'Italy') . " | Intake: {$intakeVal}\n"
                . "Academics: {$eduLevel} -> {$targetDegree} | GPA: {$gpaRawVal} | Tests: " . ($testsStr ?: 'None Yet') . "\n"
                . "Notes: {$notesVal}\n\n"
                . "Calendar Invite: https://opengateoverseas.it/api/consultations/{$code}/ics\n"
                . "View all leads at: https://opengateoverseas.it/admin\n",
                $email
            );

            send_json(201, [
                'confirmation_code' => $code,
                'ics_url' => "/api/consultations/{$code}/ics",
                'counselor_name' => $counselorName,
                'preferred_date' => $preferredDate,
                'preferred_time' => $preferredTime,
                'counseling_mode' => $counselingMode,
                'countries' => $countriesStr ?: 'Italy',
            ]);
        }

        if ($path === '/applications') {
            $fullName = trim((string)($data['full_name'] ?? ''));
            $email = trim((string)($data['email'] ?? ''));
            $phone = trim((string)($data['phone'] ?? ''));
            $programIds = is_array($data['program_ids'] ?? null) ? $data['program_ids'] : [];
            $programNames = is_array($data['program_names'] ?? null) ? $data['program_names'] : [];

            if (strlen($fullName) < 2 || !is_valid_email($email)) {
                send_json(400, ['error' => 'Please enter your full name and valid email address.']);
            }

            $ref = make_code('OPG-APP');
            $gpaRawApp = trim((string)($data['gpa_raw'] ?? ''));
            $intakeApp = trim((string)($data['intake'] ?? 'Fall 2027'));
            $statementApp = trim((string)($data['statement_note'] ?? ''));

            store_insert_application($mode, [
                'application_ref' => $ref,
                'program_ids' => json_encode($programIds, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                'program_names' => json_encode($programNames, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                'full_name' => $fullName,
                'email' => $email,
                'phone' => $phone,
                'gpa_raw' => $gpaRawApp,
                'intake' => $intakeApp,
                'statement_note' => $statementApp,
                'created_at' => utc_now(),
            ]);

            $progList = !empty($programNames) ? implode(', ', $programNames) : implode(', ', $programIds);
            dispatch_lead_notification(
                "[OpenGate Application] {$ref} — {$fullName}",
                "New Direct Program Application submitted:\n\n"
                . "Reference: {$ref}\n"
                . "Applicant: {$fullName}\n"
                . "Email: {$email}\n"
                . "Phone: {$phone}\n"
                . "Intake: {$intakeApp} | GPA: {$gpaRawApp}\n"
                . "Selected Programs: {$progList}\n"
                . "Note: {$statementApp}\n\n"
                . "View all leads at: https://opengateoverseas.it/admin\n",
                $email
            );

            send_json(201, [
                'application_ref' => $ref,
                'message' => "Application dossier {$ref} logged for direct admissions desk review.",
            ]);
        }

        if ($path === '/contact') {
            $fullName = trim((string)($data['full_name'] ?? ''));
            $email = trim((string)($data['email'] ?? ''));
            $message = trim((string)($data['message'] ?? ''));
            if (strlen($fullName) < 2 || !is_valid_email($email) || strlen($message) < 8) {
                send_json(400, ['error' => 'Please enter your name, valid email, and inquiry details (minimum 8 characters).']);
            }

            $ticketRef = make_code('OPG-TKT');
            $hubCity = trim((string)($data['hub_city'] ?? 'Palermo'));
            $category = trim((string)($data['category'] ?? 'Admissions Inquiry'));
            $phoneContact = trim((string)($data['phone'] ?? ''));

            store_insert_contact($mode, [
                'ticket_ref' => $ticketRef,
                'hub_city' => $hubCity,
                'category' => $category,
                'full_name' => $fullName,
                'email' => $email,
                'phone' => $phoneContact,
                'message' => $message,
                'created_at' => utc_now(),
            ]);

            dispatch_lead_notification(
                "[OpenGate Inquiry - {$hubCity}] {$ticketRef} — {$fullName}",
                "New Contact Dispatch Ticket:\n\n"
                . "Ticket: {$ticketRef}\n"
                . "Desk / Hub: {$hubCity} | Category: {$category}\n"
                . "Name: {$fullName}\n"
                . "Email: {$email}\n"
                . "Phone: {$phoneContact}\n\n"
                . "Message:\n{$message}\n\n"
                . "View all leads at: https://opengateoverseas.it/admin\n",
                $email
            );

            send_json(201, [
                'ticket_ref' => $ticketRef,
                'hub_city' => $hubCity,
                'message' => "Dispatch ticket {$ticketRef} assigned to our regional desk.",
            ]);
        }

        if ($path === '/newsletter') {
            $email = strtolower(trim((string)($data['email'] ?? '')));
            if (!is_valid_email($email)) {
                send_json(400, ['error' => 'Please provide a valid email address.']);
            }

            $created = store_subscribe_newsletter($mode, $email, utc_now());
            if (!$created) {
                send_json(200, [
                    'status' => 'already_subscribed',
                    'message' => 'This email is already subscribed (info@opengateoverseas.it).',
                ]);
            }

            dispatch_lead_notification(
                "[OpenGate Newsletter] New subscriber: {$email}",
                "A new subscriber joined the OpenGate Overseas digest:\n\nEmail: {$email}\nSubscribed At: " . utc_now() . "\n",
                $email
            );

            send_json(201, [
                'status' => 'subscribed',
                'message' => 'Subscription logged for info@opengateoverseas.it.',
            ]);
        }

        if ($path === '/admin/setup') {
            $cfg = load_admin_config();
            if (!empty($cfg['password_hash'])) {
                send_json(403, ['error' => 'Admin passphrase is already configured. Please log in.']);
            }
            $pass = (string)($data['passphrase'] ?? '');
            if (strlen($pass) < 8) {
                send_json(400, ['error' => 'Passphrase must be at least 8 characters long.']);
            }
            $notifyEmail = trim((string)($data['notify_email'] ?? 'info@opengateoverseas.it'));
            if (!is_valid_email($notifyEmail)) {
                send_json(400, ['error' => 'Please enter a valid notification email address.']);
            }
            $cfg['password_hash'] = password_hash($pass, PASSWORD_DEFAULT);
            $cfg['hmac_secret'] = bin2hex(random_bytes(32));
            $cfg['notify_email'] = $notifyEmail;
            $cfg['created_at'] = utc_now();
            save_admin_config($cfg);
            issue_admin_cookie($cfg);
            send_json(201, [
                'authenticated' => true,
                'setup_required' => false,
                'notify_email' => $cfg['notify_email'],
            ]);
        }

        if ($path === '/admin/login') {
            if (!check_and_record_login_attempt(false, false)) {
                send_json(429, ['error' => 'Too many failed attempts. Please wait 15 minutes and try again.']);
            }
            $cfg = load_admin_config();
            if (empty($cfg['password_hash'])) {
                send_json(400, ['error' => 'Admin setup has not been completed yet.']);
            }
            $pass = (string)($data['passphrase'] ?? '');
            if (!password_verify($pass, (string)$cfg['password_hash'])) {
                check_and_record_login_attempt(true, false);
                send_json(401, ['error' => 'Invalid passphrase.']);
            }
            check_and_record_login_attempt(false, true);
            issue_admin_cookie($cfg);
            send_json(200, ['authenticated' => true]);
        }

        if ($path === '/admin/logout') {
            set_admin_cookie('', time() - 3600);
            send_json(200, ['authenticated' => false]);
        }

        if ($path === '/admin/settings') {
            $cfg = load_admin_config();
            if (!is_admin_authenticated($cfg)) {
                send_json(401, ['error' => 'Authentication required']);
            }
            $notifyEmail = trim((string)($data['notify_email'] ?? $cfg['notify_email']));
            if (!is_valid_email($notifyEmail)) {
                send_json(400, ['error' => 'Please enter a valid notification email address.']);
            }
            $cfg['notify_email'] = $notifyEmail;
            $cfg['notify_enabled'] = (bool)($data['notify_enabled'] ?? true);
            $cfg['smtp_enabled'] = (bool)($data['smtp_enabled'] ?? false);
            $cfg['smtp_host'] = trim((string)($data['smtp_host'] ?? $cfg['smtp_host'])) ?: 'smtp.ionos.it';
            $cfg['smtp_port'] = (int)($data['smtp_port'] ?? $cfg['smtp_port']) ?: 465;
            $cfg['smtp_user'] = trim((string)($data['smtp_user'] ?? $cfg['smtp_user'])) ?: 'info@opengateoverseas.it';
            $newSmtpPass = (string)($data['smtp_pass'] ?? '');
            if ($newSmtpPass !== '') {
                $cfg['smtp_pass'] = $newSmtpPass;
            }
            $newPass = (string)($data['new_passphrase'] ?? '');
            if ($newPass !== '') {
                if (strlen($newPass) < 8) {
                    send_json(400, ['error' => 'New passphrase must be at least 8 characters.']);
                }
                $cfg['password_hash'] = password_hash($newPass, PASSWORD_DEFAULT);
                $cfg['hmac_secret'] = bin2hex(random_bytes(32));
                issue_admin_cookie($cfg);
            }
            save_admin_config($cfg);
            send_json(200, [
                'saved' => true,
                'notify_email' => $cfg['notify_email'],
                'notify_enabled' => $cfg['notify_enabled'],
                'smtp_enabled' => $cfg['smtp_enabled'],
                'has_smtp_pass' => !empty($cfg['smtp_pass']),
            ]);
        }

        if ($path === '/admin/test-email') {
            $cfg = load_admin_config();
            if (!is_admin_authenticated($cfg)) {
                send_json(401, ['error' => 'Authentication required']);
            }
            $res = dispatch_lead_notification(
                '[OpenGate Test Alert] Email Notifications Active',
                "This is a test notification from OPENGATE OVERSEAS (https://opengateoverseas.it/admin).\n\n"
                . "Timestamp: " . utc_now() . "\n"
                . "Recipient: {$cfg['notify_email']}\n",
                $cfg['notify_email']
            );
            send_json(200, $res);
        }

        send_json(404, ['error' => 'Endpoint not found']);
    }

    send_json(405, ['error' => 'Method not allowed']);
} catch (Throwable $e) {
    send_json(500, ['error' => 'Internal server error']);
}
