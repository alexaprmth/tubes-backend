# TransRent API Black Box Test

Import the collection and the `TransRent API` environment into Postman.

## Running

1. Start the backend at `http://localhost:4100` with `PAYMENT_MODE=MIDTRANS_SANDBOX`.
2. Select the environment and run the folders in order, starting from `00 Setup and API`.
3. Set `gpsToken` to the exact backend `GPS_INGEST_TOKEN` when GPS ingestion is configured.
4. Payment scenarios use Midtrans Sandbox only. After a checkout request returns `checkout.redirectUrl` or `checkout.token`, complete the payment in the Sandbox web page, then run the matching `Sync Midtrans` request.
5. If the backend is only on localhost, Midtrans cannot deliver a webhook directly; the sync request is the supported local verification path.
6. Requests that depend on an unpaid order are skipped until the sync response reports `PAID`. Re-run the dependent folder after completing the web payment.
7. The collection creates synthetic QA records. Use a fresh test backend or an isolated database for repeatable runs.

The collection stores IDs and response-derived values in the environment so later requests can consume the records created by earlier requests.
