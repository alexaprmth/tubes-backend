const labels = {
  PENDING_PAYMENT: 'Menunggu pembayaran', CONFIRMED: 'Dikonfirmasi',
  RENTED: 'Sedang disewa', EXPIRED: 'Kedaluwarsa', CANCELLED: 'Dibatalkan',
  ACTIVE: 'Rental aktif', RETURN_PENDING_REVIEW: 'Menunggu pemeriksaan pengembalian',
  COMPLETED: 'Selesai', AVAILABLE: 'Tersedia', MAINTENANCE: 'Perawatan',
  RETURN_INSPECTION: 'Pemeriksaan pengembalian', READY: 'GPS siap',
  FAULTY: 'GPS bermasalah', VERIFIED: 'Terverifikasi', PENDING: 'Menunggu verifikasi',
  SUSPENDED: 'Ditangguhkan', REJECTED: 'Ditolak', ISSUED: 'Diterbitkan',
  DISPUTED: 'Disengketakan', OPEN: 'Menunggu keputusan', ACCEPTED: 'Sengketa diterima',
  ADJUSTED: 'Disesuaikan', APPROVED: 'Disetujui',
  APPROVED_SIMULATED: 'Pengembalian dana disetujui (simulasi)',
  REFUNDED_SIMULATED: 'Dana dikembalikan (transaksi demo lama)',
  REFUND_PENDING: 'Menunggu pencatatan pengembalian dana',
  REFUNDED_INTERNAL: 'Pengembalian dana internal tercatat', PAID: 'Dibayar',
  NOT_REQUIRED: 'Tidak diperlukan', NOT_INSTALLED: 'Belum terpasang',
  OFFLINE: 'Tidak tersambung', INACTIVE: 'Tidak aktif', SCHEDULED: 'Terjadwal',
  IN_PROGRESS: 'Sedang dikerjakan', SERVICE: 'Perawatan rutin', REPAIR: 'Perbaikan',
  WAITING_OWNER: 'Menunggu pemilik rental', WAITING_REVIEW: 'Menunggu pemeriksaan',
  REVISION_REQUIRED: 'Perlu perbaikan', SENT: 'Terkirim', FAILED: 'Gagal dikirim',
  PREPARING: 'Sedang disiapkan'
};
export const humanStatus = (value) => labels[value] || String(value || '').replaceAll('_', ' ');
