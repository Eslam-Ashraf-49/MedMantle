declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    /** Explicitly enabled only on isolated, synthetic-data proof environments. */
    ERP_ACCESS_PROOF?: string;
  }
}
