import { useState, useEffect, useRef, useCallback } from 'react';

export default function Payment({ 
  bookingId, 
  paymentId, 
  paymentData,
  qrCode, 
  selectedPackage, 
  onPaymentSuccess, 
  onCancel, 
  onRefresh, 
  checkPaymentStatus,
  mockMode,
  onSimulateSuccess,
  error 
}) {
  // 15-minute countdown timer (900 seconds)
  const INITIAL_TIMEOUT_SECONDS = 900;
  const [timeLeft, setTimeLeft] = useState(INITIAL_TIMEOUT_SECONDS);
  const [isPaid, setIsPaid] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [paidMethod, setPaidMethod] = useState('');

  const pollIntervalRef = useRef(null);
  const timerIntervalRef = useRef(null);
  const successTimeoutRef = useRef(null);
  const isNavigatingRef = useRef(false);

  // Helper format price to Rupiah
  const formatRupiah = (val) => {
    if (!val && val !== 0) return 'Rp 25.000';
    if (typeof val === 'string' && val.trim().startsWith('Rp')) return val;
    const num = parseFloat(String(val).replace(/[^0-9.-]+/g, ''));
    if (isNaN(num)) return 'Rp 25.000';
    return `Rp ${Math.round(num).toLocaleString('id-ID')}`;
  };

  // Get dynamic price from paymentData or package
  const getDisplayPrice = () => {
    if (paymentData?.amount !== undefined && paymentData?.amount !== null && paymentData?.amount !== '') {
      return formatRupiah(paymentData.amount);
    }
    if (selectedPackage) {
      if (selectedPackage.price) return selectedPackage.price;
      const amount = selectedPackage.total_amount ?? selectedPackage.extra_price ?? selectedPackage.amount;
      if (amount !== undefined && amount !== null && amount !== '') {
        return formatRupiah(amount);
      }
    }
    return 'Rp 25.000';
  };

  // Map package name
  const getPackageDisplayName = (pkg) => {
    if (!pkg) return 'Photobox Session (2 Cetak)';
    if (pkg.name) return pkg.name;
    const copies = pkg.quantity || pkg.copies || 2;
    return `${copies} Cetak`;
  };

  const getQuantityDisplay = (pkg) => {
    if (!pkg) return 2;
    return pkg.quantity || pkg.copies || 2;
  };

  // Format MM:SS
  const formatTime = (seconds) => {
    if (seconds <= 0) return '00:00';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // QR Image URL parser (URL, Data URI, or raw string fallback to qrserver)
  const getQrImageUrl = (code) => {
    if (!code) return '';
    if (code.startsWith('http://') || code.startsWith('https://') || code.startsWith('data:')) {
      return code;
    }
    return `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(code)}`;
  };

  // Clean all running timers
  const clearAllTimers = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (successTimeoutRef.current) {
      clearTimeout(successTimeoutRef.current);
      successTimeoutRef.current = null;
    }
  }, []);

  // Countdown Timer Effect
  useEffect(() => {
    // Reset timer when QR code is refreshed
    setTimeLeft(INITIAL_TIMEOUT_SECONDS);

    timerIntervalRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    };
  }, [qrCode, INITIAL_TIMEOUT_SECONDS]);

  // Handle Payment Success Transition
  const triggerSuccessTransition = useCallback((method = 'QRIS Bayar.gg') => {
    if (isNavigatingRef.current) return;
    isNavigatingRef.current = true;

    clearAllTimers();
    setIsPaid(true);
    setPaidMethod(method);

    // 1.5-second delay before navigating to the next screen (Layar Pilih Frame)
    successTimeoutRef.current = setTimeout(() => {
      onPaymentSuccess();
    }, 1500);
  }, [clearAllTimers, onPaymentSuccess]);

  // Background Auto-Polling Payment Status Effect (every 2.5 seconds)
  useEffect(() => {
    if (!paymentId || timeLeft <= 0 || isPaid) {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      return;
    }

    const checkStatus = async () => {
      try {
        const res = await checkPaymentStatus(paymentId);
        const status = typeof res === 'string' ? res : (res?.status || res?.payment?.status);
        const method = res?.payment?.payment_method || 'QRIS Bayar.gg';

        if (status === 'paid' || status === 'settlement') {
          triggerSuccessTransition(method);
        }
      } catch (silentErr) {
        // Silent error: ignore temporary network timeout/disconnect during polling
        console.warn('Silent network retry during payment polling:', silentErr?.message || silentErr);
      }
    };

    pollIntervalRef.current = setInterval(checkStatus, 2500);

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [paymentId, timeLeft, isPaid, checkPaymentStatus, triggerSuccessTransition]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearAllTimers();
    };
  }, [clearAllTimers]);

  // Refresh handler
  const handleRefreshClick = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      setTimeLeft(INITIAL_TIMEOUT_SECONDS);
      if (onRefresh) {
        await onRefresh();
      }
    } catch (err) {
      console.error('Refresh QR failed:', err);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Cancel handler
  const handleCancelClick = () => {
    clearAllTimers();
    if (onCancel) {
      onCancel();
    }
  };

  // Dev bypass click
  const handleSimulateClick = () => {
    if (onSimulateSuccess) {
      triggerSuccessTransition('Simulasi Dev');
      onSimulateSuccess();
    } else {
      triggerSuccessTransition('Simulasi Dev');
    }
  };

  const isExpired = timeLeft <= 0 && !isPaid;

  return (
    <div className="pay-split-container">
      {/* Top Header Bar */}
      <div className="booking-header-bar">
        <h2 className="booking-header-title">CuitBox</h2>
        <div style={{ display: 'flex', gap: '20px' }}>
          <button className="welcome-header-icon" title="Bantuan">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="welcome-header-svg">
              <circle cx="12" cy="12" r="10" />
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </button>
          <button className="welcome-header-icon" title="Bahasa">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="welcome-header-svg">
              <circle cx="12" cy="12" r="10" />
              <line x1="2" y1="12" x2="22" y2="12" />
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Main Content Workspace Wrapper */}
      <div className="pay-content-wrapper">
        
        {/* Centered Top Title & Description */}
        <div className="frame-title-container">
          <h1 className="frame-selection-title">Pembayaran QRIS</h1>
          <p className="frame-selection-subtitle">
            Scan kode QR menggunakan aplikasi e-wallet atau mobile banking Anda untuk memulai sesi foto.
          </p>
        </div>

        {/* Left & Right Panels Container */}
        <div className="pay-columns-container">
          
          {/* Left Panel - QR Receipt Card */}
          <div className="pay-left-panel">
            <div className="pay-qr-card">
              
              {/* Payment Status Pill */}
              <div className="pay-status-row">
                {isPaid ? (
                  <span className="pay-status-badge-success">
                    <span className="status-dot-green"></span>
                    <span>Pembayaran Terverifikasi</span>
                  </span>
                ) : isExpired ? (
                  <span className="pay-status-badge-expired">
                    <span>Waktu Pembayaran Habis</span>
                  </span>
                ) : (
                  <span className="pay-status-badge-pending">
                    <span className="status-dot-pulse"></span>
                    <span>Menunggu Pembayaran</span>
                  </span>
                )}
              </div>

              {/* QR Image Presentation */}
              <div className="pay-qr-wrapper">
                {qrCode && !isExpired ? (
                  <img 
                    src={getQrImageUrl(qrCode)} 
                    alt="QRIS Bayar.gg" 
                    className="pay-qr-img" 
                  />
                ) : isExpired ? (
                  <div className="pay-qr-placeholder pay-qr-expired">
                    <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="12" y1="8" x2="12" y2="12" />
                      <line x1="12" y1="16" x2="12.01" y2="16" />
                    </svg>
                    <p className="pay-qr-expired-text">Kode QR Kedaluwarsa</p>
                    <button className="btn-coba-lagi" onClick={handleRefreshClick} disabled={isRefreshing}>
                      {isRefreshing ? 'Membuat QR...' : '🔄 Buat QR Baru'}
                    </button>
                  </div>
                ) : (
                  <div className="pay-qr-placeholder">
                    <div className="pay-qr-spinner"></div>
                    <p style={{ marginTop: '12px', fontSize: '13px', color: '#64748b' }}>Menyiapkan QRIS...</p>
                  </div>
                )}
              </div>

              {/* QRIS Instruction Text */}
              <p className="pay-qris-instruction">
                Scan QRIS menggunakan <strong>GoPay, OVO, DANA, BCA</strong>, atau <strong>m-Banking apa pun</strong>
              </p>

              {/* Supported Payment Badges */}
              <div className="pay-badges-row">
                <span className="pay-badge-pill">QRIS</span>
                <span className="pay-badge-pill">GoPay</span>
                <span className="pay-badge-pill">OVO</span>
                <span className="pay-badge-pill">DANA</span>
                <span className="pay-badge-pill">BCA</span>
                <span className="pay-badge-pill">m-Banking</span>
              </div>

              <div className="pay-price-divider"></div>

              {/* Price Details */}
              <p className="pay-price-label">Total Pembayaran</p>
              <h1 className="pay-price-val">{getDisplayPrice()}</h1>

              {/* Expiration Timer Bar */}
              <div className={`pay-timer-bar ${isExpired ? 'pay-timer-expired' : ''}`}>
                <div className="pay-timer-left">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  <span>{isExpired ? 'Waktu pembayaran habis' : 'QR code berlaku selama'}</span>
                </div>
                <div className="pay-timer-val">
                  {formatTime(timeLeft)}
                </div>
              </div>

            </div>
          </div>

          {/* Right Panel - Session Summary, Help Box, Action Buttons */}
          <div className="pay-right-panel">
            {/* Summary Card */}
            <div className="pay-summary-card">
              <h3 className="pay-summary-title">Ringkasan Sesi</h3>
              
              <div className="pay-summary-row">
                <span className="pay-summary-label">Paket Pilihan</span>
                <span className="pay-summary-value">{getPackageDisplayName(selectedPackage)}</span>
              </div>
              
              <div className="pay-summary-row">
                <span className="pay-summary-label">Jumlah Cetak</span>
                <span className="pay-summary-value">{getQuantityDisplay(selectedPackage)} Lembar</span>
              </div>

              <div className="pay-summary-row">
                <span className="pay-summary-label">Metode Pembayaran</span>
                <span className="pay-summary-value">QRIS Dinamis (Bayar.gg)</span>
              </div>

              {paymentData?.id && (
                <div className="pay-summary-row">
                  <span className="pay-summary-label">ID Transaksi</span>
                  <span className="pay-summary-value" style={{ fontSize: '12px', fontFamily: 'monospace' }}>
                    {paymentData.id}
                  </span>
                </div>
              )}
            </div>

            {/* Help block */}
            <div className="pay-help-box">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1e3a8a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginTop: '1px', flexShrink: 0 }}>
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
              <p className="pay-help-text">
                Buka aplikasi perbankan atau dompet digital Anda, pilih menu Scan / QRIS, lalu arahkan kamera ke kode QR.
              </p>
            </div>

            {/* Actions buttons Row */}
            <div className="pay-actions-row">
              <button 
                className="btn-refresh" 
                onClick={handleRefreshClick}
                disabled={isRefreshing || isPaid}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={isRefreshing ? 'spin-icon' : ''}>
                  <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
                </svg>
                {isRefreshing ? 'Memuat...' : 'Refresh QR'}
              </button>

              <button 
                className="btn-cancel" 
                onClick={handleCancelClick}
                disabled={isPaid}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
                Batal / Kembali
              </button>
            </div>

            {/* Developer mode quick bypass */}
            {(mockMode || import.meta.env.DEV) && (
              <button 
                className="btn-success-mock" 
                onClick={handleSimulateClick}
                style={{ 
                  backgroundColor: '#10b981', 
                  color: 'white', 
                  border: 'none', 
                  padding: '12px 20px', 
                  borderRadius: '12px', 
                  fontWeight: 'bold', 
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  width: '100%',
                  marginTop: '12px',
                  transition: 'background-color 0.2s',
                  boxShadow: '0 4px 12px rgba(16, 185, 129, 0.2)'
                }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                [Dev Mode] Bypass / Simulasi Pembayaran Sukses
              </button>
            )}

            {error && <p className="kiosk-error" style={{ marginTop: '15px' }}>{error}</p>}
          </div>

        </div>

      </div>

      {/* SUCCESS OVERLAY WITH ANIMATED GREEN CHECKMARK */}
      {isPaid && (
        <div className="pay-success-overlay">
          <div className="pay-success-card">
            <div className="pay-success-icon-wrap">
              <svg className="pay-success-svg" viewBox="0 0 52 52">
                <circle className="pay-success-circle" cx="26" cy="26" r="24" fill="none" />
                <path className="pay-success-check" fill="none" d="M14.1 27.2l7.1 7.2 16.7-16.8" />
              </svg>
            </div>
            <h2 className="pay-success-title">Pembayaran Berhasil Diterima!</h2>
            <p className="pay-success-subtitle">
              {paidMethod} • {getDisplayPrice()}
            </p>
            <div className="pay-success-redirect">
              <span className="pay-success-redirect-dot"></span>
              <span>Mengalihkan ke pemilihan frame...</span>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="welcome-footer">
        <div className="connection-status">
          <span className="wifi-icon"></span>
          <span>Online & Siap</span>
        </div>
        <div>© 2026 CuitBox Photobox Kiosk. Powered by Bayar.gg</div>
      </div>
    </div>
  );
}
