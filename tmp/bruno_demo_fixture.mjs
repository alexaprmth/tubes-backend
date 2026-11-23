for (const key of ['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','SUPABASE_SECRET_KEY','SUPABASE_ANON_KEY']) process.env[key]='';
process.env.ALLOW_DEMO_AUTH='true';
process.env.PAYMENT_MODE='MIDTRANS_SANDBOX';
process.env.GPS_INGEST_TOKEN='synthetic-gps-test-token-at-least-32-characters';
