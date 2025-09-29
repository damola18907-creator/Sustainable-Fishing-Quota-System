(define-constant ERR-NOT-AUTHORIZED u300)
(define-constant ERR-INVALID-VESSEL u301)
(define-constant ERR-INVALID-SPECIES u302)
(define-constant ERR-INVALID-AMOUNT u303)
(define-constant ERR-INVALID-TIMESTAMP u304)
(define-constant ERR-INVALID-HASH u305)
(define-constant ERR-INVALID-REGION u306)
(define-constant ERR-LOG-ALREADY-EXISTS u307)
(define-constant ERR-NO-LOG u308)
(define-constant ERR-SEASON-NOT-ACTIVE u309)
(define-constant ERR-INVALID-ORACLE u310)
(define-constant ERR-LOG-LOCKED u311)
(define-constant ERR-INVALID-UPDATE-PARAM u312)
(define-constant ERR-MAX-LOGS-EXCEEDED u313)

(define-data-var admin principal tx-sender)
(define-data-var sensor-oracle-contract principal 'SP000000000000000000002Q6VF78)
(define-data-var compliance-verifier-contract principal 'SP000000000000000000002Q6VF78)
(define-data-var max-logs-per-vessel uint u1000)
(define-data-var log-lock-period uint u144)
(define-data-var active-season-start uint u0)
(define-data-var active-season-end uint u0)
(define-data-var next-log-id uint u0)

(define-map catch-logs
  { log-id: uint }
  { vessel-id: principal,
    species: (string-ascii 32),
    amount: uint,
    timestamp: uint,
    data-hash: (buff 32),
    region: (string-ascii 64),
    verified: bool,
    locked-until: uint })

(define-map vessel-log-ids
  { vessel-id: principal }
  (list 1000 uint))

(define-map vessel-total-catches
  { vessel-id: principal, species: (string-ascii 32) }
  uint)

(define-map region-total-catches
  { region: (string-ascii 64), species: (string-ascii 32) }
  uint)

(define-read-only (get-catch-log (log-id uint))
  (map-get? catch-logs { log-id: log-id }))

(define-read-only (get-vessel-logs (vessel principal))
  (map-get? vessel-log-ids { vessel-id: vessel }))

(define-read-only (get-vessel-total-catch (vessel principal) (species (string-ascii 32)))
  (default-to u0 (map-get? vessel-total-catches { vessel-id: vessel, species: species })))

(define-read-only (get-region-total-catch (region (string-ascii 64)) (species (string-ascii 32)))
  (default-to u0 (map-get? region-total-catches { region: region, species: species })))

(define-private (validate-vessel (vessel principal))
  (if (is-eq vessel tx-sender)
      (ok true)
      (err ERR-INVALID-VESSEL)))

(define-private (validate-species (species (string-ascii 32)))
  (if (> (len species) u0)
      (ok true)
      (err ERR-INVALID-SPECIES)))

(define-private (validate-amount (amount uint))
  (if (> amount u0)
      (ok true)
      (err ERR-INVALID-AMOUNT)))

(define-private (validate-timestamp (ts uint))
  (if (and (>= ts (var-get active-season-start)) (<= ts (var-get active-season-end)))
      (ok true)
      (err ERR-SEASON-NOT-ACTIVE)))

(define-private (validate-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
      (ok true)
      (err ERR-INVALID-HASH)))

(define-private (validate-region (region (string-ascii 64)))
  (if (> (len region) u0)
      (ok true)
      (err ERR-INVALID-REGION)))

(define-private (validate-oracle (caller principal))
  (if (is-eq caller (var-get sensor-oracle-contract))
      (ok true)
      (err ERR-INVALID-ORACLE)))

(define-private (is-admin (caller principal))
  (if (is-eq caller (var-get admin))
      (ok true)
      (err ERR-NOT-AUTHORIZED)))

(define-private (update-totals (vessel principal) (species (string-ascii 32)) (region (string-ascii 64)) (amount uint))
  (let ((vessel-total (default-to u0 (map-get? vessel-total-catches { vessel-id: vessel, species: species })))
        (region-total (default-to u0 (map-get? region-total-catches { region: region, species: species }))))
    (map-set vessel-total-catches { vessel-id: vessel, species: species } (+ vessel-total amount))
    (map-set region-total-catches { region: region, species: species } (+ region-total amount))
    (ok true)))

(define-public (set-admin (new-admin principal))
  (begin
    (try! (is-admin tx-sender))
    (var-set admin new-admin)
    (ok true)))

(define-public (set-sensor-oracle (contract principal))
  (begin
    (try! (is-admin tx-sender))
    (var-set sensor-oracle-contract contract)
    (ok true)))

(define-public (set-compliance-verifier (contract principal))
  (begin
    (try! (is-admin tx-sender))
    (var-set compliance-verifier-contract contract)
    (ok true)))

(define-public (set-max-logs-per-vessel (max uint))
  (begin
    (try! (is-admin tx-sender))
    (asserts! (> max u0) (err ERR-INVALID-UPDATE-PARAM))
    (var-set max-logs-per-vessel max)
    (ok true)))

(define-public (set-log-lock-period (period uint))
  (begin
    (try! (is-admin tx-sender))
    (asserts! (> period u0) (err ERR-INVALID-UPDATE-PARAM))
    (var-set log-lock-period period)
    (ok true)))

(define-public (set-active-season (start uint) (end uint))
  (begin
    (try! (is-admin tx-sender))
    (asserts! (< start end) (err ERR-INVALID-TIMESTAMP))
    (var-set active-season-start start)
    (var-set active-season-end end)
    (ok true)))

(define-public (submit-catch-log (species (string-ascii 32)) (amount uint) (timestamp uint) (data-hash (buff 32)) (region (string-ascii 64)))
  (let ((log-id (var-get next-log-id))
        (vessel tx-sender)
        (logs (default-to (list) (map-get? vessel-log-ids { vessel-id: vessel }))))
    (try! (validate-vessel vessel))
    (try! (validate-species species))
    (try! (validate-amount amount))
    (try! (validate-timestamp timestamp))
    (try! (validate-hash data-hash))
    (try! (validate-region region))
    (asserts! (< (len logs) (var-get max-logs-per-vessel)) (err ERR-MAX-LOGS-EXCEEDED))
    (map-set catch-logs { log-id: log-id }
      { vessel-id: vessel,
        species: species,
        amount: amount,
        timestamp: timestamp,
        data-hash: data-hash,
        region: region,
        verified: false,
        locked-until: (+ block-height (var-get log-lock-period)) })
    (map-set vessel-log-ids { vessel-id: vessel } (append logs log-id))
    (var-set next-log-id (+ log-id u1))
    (print { event: "catch-log-submitted", log-id: log-id, vessel: vessel })
    (ok log-id)))

(define-public (verify-catch-log (log-id uint))
  (let ((log (unwrap! (map-get? catch-logs { log-id: log-id }) (err ERR-NO-LOG))))
    (try! (validate-oracle tx-sender))
    (asserts! (not (get verified log)) (err ERR_LOG_ALREADY_EXISTS))
    (asserts! (>= block-height (get locked-until log)) (err ERR_LOG-LOCKED))
    (map-set catch-logs { log-id: log-id }
      (merge log { verified: true }))
    (try! (update-totals (get vessel-id log) (get species log) (get region log) (get amount log)))
    (try! (contract-call? .compliance-verifier check-and-update-compliance (get vessel-id log) (get species log) (get region log)))
    (print { event: "catch-log-verified", log-id: log-id })
    (ok true)))