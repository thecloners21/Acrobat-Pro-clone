<?php
/* =====================================================================
   process.php — operazioni server su PDF via Ghostscript (opzionali)
     op=compress  -> riduce le dimensioni (qualità screen/ebook/printer)
     op=protect   -> applica password (cifratura)
   Richiede `gs` installato e shell_exec abilitato.
   ===================================================================== */
require_once __DIR__ . '/_lib.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') json_out(['ok' => false, 'error' => 'POST richiesto'], 405);
if (!can_exec())  json_out(['ok' => false, 'error' => 'shell_exec disabilitato sul server']);
$gs = gs_bin();
if (!$gs) json_out(['ok' => false, 'error' => 'Ghostscript non disponibile sul server']);

$b   = read_json_body();
$op  = $b['op']   ?? '';
$src = resolve_upload((string)($b['path'] ?? ''));
if (!$src) json_out(['ok' => false, 'error' => 'file sorgente non trovato']);

if (!is_dir(REND_DIR)) @mkdir(REND_DIR, 0775, true);
$out = REND_DIR . '/' . pathinfo($src, PATHINFO_FILENAME) . '_' . $op . '_' . bin2hex(random_bytes(3)) . '.pdf';

if ($op === 'compress') {
    $q = in_array(($b['quality'] ?? ''), ['screen', 'ebook', 'printer', 'prepress'], true) ? $b['quality'] : 'ebook';
    $cmd = sprintf(
        '%s -sDEVICE=pdfwrite -dCompatibilityLevel=1.5 -dPDFSETTINGS=/%s -dNOPAUSE -dQUIET -dBATCH -sOutputFile=%s %s 2>&1',
        escapeshellarg($gs), $q, escapeshellarg($out), escapeshellarg($src)
    );
} elseif ($op === 'protect') {
    $user  = (string)($b['user'] ?? '');
    $owner = (string)($b['owner'] ?? $user);
    if ($user === '') json_out(['ok' => false, 'error' => 'password mancante']);
    $cmd = sprintf(
        '%s -sDEVICE=pdfwrite -dNOPAUSE -dQUIET -dBATCH -sOwnerPassword=%s -sUserPassword=%s -dEncryptionR=3 -dKeyLength=128 -sOutputFile=%s %s 2>&1',
        escapeshellarg($gs), escapeshellarg($owner), escapeshellarg($user), escapeshellarg($out), escapeshellarg($src)
    );
} else {
    json_out(['ok' => false, 'error' => 'operazione sconosciuta']);
}

$log = shell_exec($cmd);
if (!is_file($out) || filesize($out) < 100) {
    json_out(['ok' => false, 'error' => 'Ghostscript fallito', 'log' => substr((string)$log, 0, 400)]);
}
json_out(['ok' => true, 'path' => 'renders/' . basename($out), 'size' => filesize($out)]);
