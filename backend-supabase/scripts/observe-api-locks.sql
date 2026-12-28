-- Read-only: sample while the same signed-in browser loads a list/publishes.
-- A single empty sample does not prove the absence of short-lived lock waits.
SELECT now() AS sampled_at, waiting.pid AS waiting_pid,
       waiting.wait_event_type, waiting.wait_event,
       round(extract(epoch FROM clock_timestamp()-waiting.query_start)*1000) AS waiting_query_ms,
       blocker.pid AS blocking_pid,
       round(extract(epoch FROM clock_timestamp()-blocker.xact_start)*1000) AS blocking_transaction_ms
FROM pg_stat_activity waiting
CROSS JOIN LATERAL unnest(pg_blocking_pids(waiting.pid)) AS blocking(pid)
JOIN pg_stat_activity blocker ON blocker.pid=blocking.pid
WHERE waiting.datname=current_database() AND waiting.wait_event_type='Lock'
ORDER BY waiting.query_start;
