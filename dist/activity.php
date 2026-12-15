<?php
header('Content-Type: application/json');
header('Cache-Control: no-store');
$cache = fopen(sys_get_temp_dir() . '/frxncois00-calendar-v1.json', 'c+');
if ($cache) flock($cache, LOCK_EX);
$data = $cache ? json_decode(stream_get_contents($cache), true) : null;
if (!$data || time() - $data['updated'] >= 300) {
    $request = curl_init('https://github.com/users/frxncois00/contributions');
    curl_setopt_array($request, [
        CURLOPT_USERAGENT => 'frxncois-portfolio',
        CURLOPT_HTTPHEADER => ['Accept-Language: en-US'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FAILONERROR => true,
        CURLOPT_TIMEOUT => 10
    ]);
    $html = curl_exec($request);
    if ($html) {
        $doc = new DOMDocument();
        @$doc->loadHTML($html, LIBXML_NONET);
        $xpath = new DOMXPath($doc);
        $counts = [];
        foreach ($xpath->query('//tool-tip[@for]') as $tip) {
            if (preg_match('/^(No|[0-9,]+) contributions? on /i', trim($tip->textContent), $match)) {
                $counts[$tip->getAttribute('for')] = (int) str_replace(',', '', $match[1]);
            }
        }
        $days = [];
        $cells = $xpath->query('//td[@data-date and @data-level]');
        foreach ($cells as $cell) {
            $id = $cell->getAttribute('id');
            if (isset($counts[$id])) {
                $days[$cell->getAttribute('data-date')] = [$counts[$id], (int)$cell->getAttribute('data-level')];
            }
        }
        if (count($days) >= 365 && count($days) === $cells->length) {
            ksort($days);
            $data = ['updated' => time(), 'days' => $days];
            if ($cache) {
                rewind($cache);
                ftruncate($cache, 0);
                fwrite($cache, json_encode($data));
            }
        }
    }
}
if ($cache) fclose($cache);
if (!$data) http_response_code(503);
echo json_encode($data ?: ['error' => 'Calendar unavailable']);
