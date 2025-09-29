(define-constant ERR-NO-QUOTA u100)
(define-constant ERR-EXCEEDED-QUOTA u101)
(define-constant ERR-INVALID-CATCH u102)
(define-constant ERR-NOT-AUTHORIZED u103)
(define-constant ERR-INVALID-VESSEL u104)
(define-constant ERR-INVALID-SPECIES u105)
(define-constant ERR-INVALID-TIMESTAMP u106)
(define-constant ERR-COMPLIANCE-ALREADY-SET u107)
(define-constant ERR-INVALID-QUOTA-ADJUST u108)
(define-constant ERR-NO-PENDING-CATCH u109)
(define-constant ERR-INVALID-PENALTY u110)
(define-constant ERR-INVALID-REWARD u111)
(define-constant ERR-QUOTA-EXPIRED u112)
(define-constant ERR-INVALID-REGION u113)
(define-constant ERR-MAX-VIOLATIONS-EXCEEDED u114)
(define-constant ERR-INVALID-AGGREGATION u115)
(define-constant ERR-NO-ACTIVE-SEASON u116)
(define-constant ERR-INVALID-ORACLE u117)
(define-constant ERR-COMPLIANCE-LOCKED u118)
(define-constant ERR-INVALID-UPDATE-PARAM u119)

(define-data-var admin principal tx-sender)
(define-data-var quota-allocator-contract principal 'SP000000000000000000002Q6VF78)
(define-data-var catch-logger-contract principal 'SP000000000000000000002Q6VF78)
(define-data-var penalty-enforcer-contract principal 'SP000000000000000000002Q6VF78)
(define-data-var max-violations uint u3)
(define-data-var compliance-lock-period uint u144)
(define-data-var active-season-start uint u0)
(define-data-var active-season-end uint u0)
(define-data-var oracle-principal (optional principal) none)

(define-map compliance-status
  { vessel-id: principal, species: (string-ascii 32) }
  { remaining-quota: uint,
    total-catch: uint,
    last-checked: uint,
    violation-count: uint,
    is-compliant: bool,
    locked-until: uint,
    region: (string-ascii 64) })

(define-map pending-catches
  { vessel-id: principal, catch-id: uint }
  { amount: uint,
    species: (string-ascii 32),
    timestamp: uint,
    verified: bool })

(define-map aggregated-compliance
  { region: (string-ascii 64) }
  { total-quota: uint,
    total-catch: uint,
    compliant-vessels: uint,
    violated-vessels: uint })

(define-read-only (get-compliance-status (vessel principal) (species (string-ascii 32)))
  (map-get? compliance-status { vessel-id: vessel, species: species }))

(define-read-only (get-pending-catch (vessel principal) (catch-id uint))
  (map-get? pending-catches { vessel-id: vessel, catch-id: catch-id }))

(define-read-only (get-aggregated-compliance (region (string-ascii 64)))
  (map-get? aggregated-compliance { region: region }))

(define-read-only (get-quota (vessel principal) (species (string-ascii 32)))
  (contract-call? .quota-allocator get-allocated-quota vessel species))

(define-read-only (get-total-catch (vessel principal) (species (string-ascii 32)))
  (contract-call? .catch-logger get-vessel-total-catch vessel species))

(define-private (validate-vessel (vessel principal))
  (if (is-eq vessel tx-sender)
      (ok true)
      (err ERR-INVALID-VESSEL)))

(define-private (validate-species (species (string-ascii 32)))
  (if (> (len species) u0)
      (ok true)
      (err ERR-INVALID-SPECIES)))

(define-private (validate-timestamp (ts uint))
  (if (and (>= ts (var-get active-season-start)) (<= ts (var-get active-season-end)))
      (ok true)
      (err ERR-INVALID-TIMESTAMP)))

(define-private (validate-amount (amount uint))
  (if (> amount u0)
      (ok true)
      (err ERR-INVALID-CATCH)))

(define-private (validate-region (region (string-ascii 64)))
  (if (> (len region) u0)
      (ok true)
      (err ERR-INVALID-REGION)))

(define-private (validate-oracle (caller principal))
  (match (var-get oracle-principal)
    some-oracle (if (is-eq caller some-oracle) (ok true) (err ERR-INVALID-ORACLE))
    (err ERR-INVALID-ORACLE)))

(define-private (is-admin (caller principal))
  (if (is-eq caller (var-get admin))
      (ok true)
      (err ERR-NOT-AUTHORIZED)))

(define-private (update-aggregated (region (string-ascii 64)) (is-compliant bool) (quota uint) (catch uint))
  (let ((agg (default-to { total-quota: u0, total-catch: u0, compliant-vessels: u0, violated-vessels: u0 }
               (map-get? aggregated-compliance { region: region }))))
    (map-set aggregated-compliance { region: region }
      { total-quota: (+ (get total-quota agg) quota),
        total-catch: (+ (get total-catch agg) catch),
        compliant-vessels: (if is-compliant (+ (get compliant-vessels agg) u1) (get compliant-vessels agg)),
        violated-vessels: (if is-compliant (get violated-vessels agg) (+ (get violated-vessels agg) u1)) })
    (ok true)))

(define-public (set-admin (new-admin principal))
  (begin
    (try! (is-admin tx-sender))
    (var-set admin new-admin)
    (ok true)))

(define-public (set-quota-allocator (contract principal))
  (begin
    (try! (is-admin tx-sender))
    (var-set quota-allocator-contract contract)
    (ok true)))

(define-public (set-catch-logger (contract principal))
  (begin
    (try! (is-admin tx-sender))
    (var-set catch-logger-contract contract)
    (ok true)))

(define-public (set-penalty-enforcer (contract principal))
  (begin
    (try! (is-admin tx-sender))
    (var-set penalty-enforcer-contract contract)
    (ok true)))

(define-public (set-max-violations (new-max uint))
  (begin
    (try! (is-admin tx-sender))
    (asserts! (> new-max u0) (err ERR-INVALID_UPDATE-PARAM))
    (var-set max-violations new-max)
    (ok true)))

(define-public (set-compliance-lock-period (period uint))
  (begin
    (try! (is-admin tx-sender))
    (asserts! (> period u0) (err ERR-INVALID_UPDATE-PARAM))
    (var-set compliance-lock-period period)
    (ok true)))

(define-public (set-active-season (start uint) (end uint))
  (begin
    (try! (is-admin tx-sender))
    (asserts! (< start end) (err ERR-INVALID-TIMESTAMP))
    (var-set active-season-start start)
    (var-set active-season-end end)
    (ok true)))

(define-public (set-oracle (oracle principal))
  (begin
    (try! (is-admin tx-sender))
    (var-set oracle-principal (some oracle))
    (ok true)))

(define-public (submit-pending-catch (catch-id uint) (amount uint) (species (string-ascii 32)) (timestamp uint) (region (string-ascii 64)))
  (begin
    (try! (validate-vessel tx-sender))
    (try! (validate-amount amount))
    (try! (validate-species species))
    (try! (validate-timestamp timestamp))
    (try! (validate-region region))
    (asserts! (is-none (map-get? pending-catches { vessel-id: tx-sender, catch-id: catch-id })) (err ERR_COMPLIANCE_ALREADY_SET))
    (map-set pending-catches { vessel-id: tx-sender, catch-id: catch-id }
      { amount: amount, species: species, timestamp: timestamp, verified: false })
    (print { event: "pending-catch-submitted", vessel: tx-sender, catch-id: catch-id })
    (ok true)))

(define-public (verify-pending-catch (vessel principal) (catch-id uint))
  (let ((pending (unwrap! (map-get? pending-catches { vessel-id: vessel, catch-id: catch-id }) (err ERR_NO_PENDING_CATCH))))
    (try! (validate-oracle tx-sender))
    (asserts! (not (get verified pending)) (err ERR_COMPLIANCE_ALREADY_SET))
    (map-set pending-catches { vessel-id: vessel, catch-id: catch-id }
      (merge pending { verified: true }))
    (try! (contract-call? .catch-logger log-catch vessel (get amount pending) (get species pending) (get timestamp pending)))
    (print { event: "catch-verified", vessel: vessel, catch-id: catch-id })
    (ok true)))

(define-public (check-and-update-compliance (vessel principal) (species (string-ascii 32)) (region (string-ascii 64)))
  (let ((quota (unwrap! (get-quota vessel species) (err ERR_NO_QUOTA)))
        (total-catch (unwrap! (get-total-catch vessel species) (err ERR_INVALID_CATCH)))
        (status-opt (get-compliance-status vessel species))
        (current-block block-height))
    (try! (validate-region region))
    (match status-opt
      status
      (begin
        (asserts! (>= current-block (get locked-until status)) (err ERR_COMPLIANCE_LOCKED))
        (let ((new-remaining (- quota total-catch))
              (is-compliant (<= total-catch quota))
              (new-violation (if is-compliant (get violation-count status) (+ (get violation-count status) u1))))
          (asserts! (< new-violation (var-get max-violations)) (err ERR_MAX_VIOLATIONS_EXCEEDED))
          (map-set compliance-status { vessel-id: vessel, species: species }
            { remaining-quota: (if is-compliant new-remaining u0),
              total-catch: total-catch,
              last-checked: current-block,
              violation-count: new-violation,
              is-compliant: is-compliant,
              locked-until: (+ current-block (var-get compliance-lock-period)),
              region: region })
          (try! (update-aggregated region is-compliant quota total-catch))
          (if is-compliant
            (try! (contract-call? .penalty-enforcer reward-vessel vessel species))
            (try! (contract-call? .penalty-enforcer penalize-vessel vessel species new-violation)))
          (print { event: "compliance-updated", vessel: vessel, species: species, compliant: is-compliant })
          (ok is-compliant)))
      (begin
        (let ((is-compliant (<= total-catch quota)))
          (map-set compliance-status { vessel-id: vessel, species: species }
            { remaining-quota: (if is-compliant (- quota total-catch) u0),
              total-catch: total-catch,
              last-checked: current-block,
              violation-count: (if is-compliant u0 u1),
              is-compliant: is-compliant,
              locked-until: (+ current-block (var-get compliance-lock-period)),
              region: region })
          (try! (update-aggregated region is-compliant quota total-catch))
          (if is-compliant
            (try! (contract-call? .penalty-enforcer reward-vessel vessel species))
            (try! (contract-call? .penalty-enforcer penalize-vessel vessel species u1)))
          (print { event: "compliance-initialized", vessel: vessel, species: species, compliant: is-compliant })
          (ok is-compliant))))))