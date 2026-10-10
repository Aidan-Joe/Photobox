import { useEffect, useState, useRef } from 'react';

export default function Booking({ bookingCode = '', setBookingCode, onSubmit, onBack, loading, error }) {
  // Ensure bookingCode is always string
  const codeStr = String(bookingCode || '');

  const [isButtonShaking, setIsButtonShaking] = useState(false);
  const [isBoxShaking, setIsBoxShaking] = useState(false);
  const [toast, setToast] = useState({ visible: false, title: '', desc: '' });
  const toastTimerRef = useRef(null);

  // BARU BERGETAR SAAT SALAH / ERROR + NOTIFIKASI MUNCUL DI ATAS SELAMA 3 DETIK
  useEffect(() => {
    if (error) {
      // 1. Getar tombol dan kotak digit saat verifikasi gagal
      setIsBoxShaking(true);
      setIsButtonShaking(true);
      const shakeTimer = setTimeout(() => {
        setIsBoxShaking(false);
        setIsButtonShaking(false);
      }, 450);

      // 2. Munculkan notifikasi di atas selama 3 detik
      const isUnpaid = error?.toLowerCase().includes('lunas');
      const title = isUnpaid ? 'Booking Belum Lunas!' : 'Kode Booking Tidak Ditemukan!';
      const desc = isUnpaid
        ? error
        : (codeStr ? `Kode '${codeStr}' tidak terdaftar.` : error);

      setToast({ visible: true, title, desc });

      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setToast((prev) => ({ ...prev, visible: false }));
      }, 3000);

      return () => {
        clearTimeout(shakeTimer);
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      };
    } else {
      setToast((prev) => ({ ...prev, visible: false }));
    }
  }, [error, codeStr]);

  // Keypad click handlers
  const handleNumClick = (num) => {
    if (codeStr.length < 6) {
      setBookingCode(codeStr + num);
    }
  };

  const handleBackspace = () => {
    setBookingCode(codeStr.slice(0, -1));
  };

  const handleClear = () => {
    setBookingCode('');
  };

  // Keyboard listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key >= '0' && e.key <= '9') {
        if (codeStr.length < 6) {
          setBookingCode(codeStr + e.key);
        }
      } else if (e.key === 'Backspace') {
        setBookingCode(codeStr.slice(0, -1));
      } else if (e.key === 'Enter') {
        if (codeStr.length === 6 && !loading) {
          onSubmit(e);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [codeStr, loading, onSubmit, setBookingCode]);

  // Alur: Pencet tombol "Masukkan Kode" -> muncul teks verifikasi -> baru bergetar kalo salah
  const handleFormSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (codeStr.length === 6 && !loading) {
      onSubmit(e);
    }
  };

  // 6 boxes display helper
  const digitBoxes = [];
  for (let i = 0; i < 6; i++) {
    const char = codeStr[i];
    const isFilled = char !== undefined;
    const isActive = i === codeStr.length && !loading;
    digitBoxes.push(
      <div 
        key={i} 
        className={`digit-box ${isFilled ? 'filled' : ''} ${isActive ? 'active' : ''} ${!isFilled && !isActive ? 'placeholder-dot' : ''}`}
      >
        {isFilled ? char : (isActive ? '' : '•')}
      </div>
    );
  }

  return (
    <div className="booking-split-container">
      {/* Top Floating Notification (muncul di atas selama 3 detik saat kode gagal) */}
      <div
        className="booking-top-toast"
        style={{
          position: 'fixed',
          top: '24px',
          left: '50%',
          transform: toast.visible ? 'translate(-50%, 0)' : 'translate(-50%, -50px)',
          opacity: toast.visible ? 1 : 0,
          pointerEvents: toast.visible ? 'auto' : 'none',
          transition: 'all 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
          zIndex: 99999,
          maxWidth: '90%',
          minWidth: '420px',
          backgroundColor: '#fff1f2',
          border: '1.5px solid #fecdd3',
          borderRadius: '16px',
          padding: '14px 22px',
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          boxShadow: '0 14px 35px -4px rgba(225, 29, 72, 0.22), 0 6px 12px -2px rgba(0, 0, 0, 0.08)',
        }}
      >
        <div
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            backgroundColor: 'rgba(239, 68, 68, 0.18)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#e11d48" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', textAlign: 'left' }}>
          <span style={{ fontSize: '15px', fontWeight: '800', color: '#9f1239', letterSpacing: '-0.01em' }}>
            {toast.title}
          </span>
          <span style={{ fontSize: '13px', color: '#be123c', lineHeight: '1.4' }}>
            {toast.desc}
          </span>
        </div>
      </div>

      {/* Top Header Bar */}
      <div className="booking-header-bar">
        <h2 className="booking-header-title">CuitBox</h2>
        <div style={{ display: 'flex', gap: '20px' }}>
          <button className="welcome-header-icon" title="Help">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="welcome-header-svg">
              <circle cx="12" cy="12" r="10" />
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </button>
          <button className="welcome-header-icon" title="Language">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="welcome-header-svg">
              <circle cx="12" cy="12" r="10" />
              <line x1="2" y1="12" x2="22" y2="12" />
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Left Panel */}
      <div className="booking-left-panel">
        <div className="booking-badge">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <span>Verifikasi Kode</span>
        </div>
        <h1 className="booking-left-title">Masukan kode anda</h1>
        <p className="booking-left-description">
          Silakan masukkan kode verifikasi 6 digit yang dikirimkan ke email Anda untuk memulai sesi foto Anda.
        </p>
        {onBack && (
          <button 
            className="btn-kembali" 
            onClick={onBack}
            disabled={loading}
            style={{ marginTop: '32px' }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            Kembali
          </button>
        )}
      </div>

      {/* Right Panel */}
      <div className="booking-right-panel">
        <div className="booking-card-wrapper">
          {/* Digit Inputs Display */}
          <div className={`digit-input-container ${isBoxShaking ? 'shake-error' : ''}`}>
            {digitBoxes}
          </div>

          {/* Virtual Numeric Keypad */}
          <div className="keypad-grid">
            <button className="keypad-btn" onClick={() => handleNumClick('1')}>1</button>
            <button className="keypad-btn" onClick={() => handleNumClick('2')}>2</button>
            <button className="keypad-btn" onClick={() => handleNumClick('3')}>3</button>

            <button className="keypad-btn" onClick={() => handleNumClick('4')}>4</button>
            <button className="keypad-btn" onClick={() => handleNumClick('5')}>5</button>
            <button className="keypad-btn" onClick={() => handleNumClick('6')}>6</button>

            <button className="keypad-btn" onClick={() => handleNumClick('7')}>7</button>
            <button className="keypad-btn" onClick={() => handleNumClick('8')}>8</button>
            <button className="keypad-btn" onClick={() => handleNumClick('9')}>9</button>

            {/* Backspace Button */}
            <button className="keypad-btn" onClick={handleBackspace} title="Delete">
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" />
                <line x1="18" y1="9" x2="12" y2="15" />
                <line x1="12" y1="9" x2="18" y2="15" />
              </svg>
            </button>

            <button className="keypad-btn" onClick={() => handleNumClick('0')}>0</button>

            {/* Clear Button */}
            <button className="keypad-btn" onClick={handleClear} title="Clear All">
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* Submit Button */}
          <button 
            className={`booking-submit-btn ${isButtonShaking ? 'shake-btn' : ''}`} 
            onClick={handleFormSubmit}
            disabled={codeStr.length !== 6 || loading}
          >
            {loading ? '⏳ Memverifikasi...' : 'Masukkan Kode'}
          </button>

        </div>
      </div>

      {/* Footer */}
      <div className="welcome-footer">
        <div className="connection-status">
          <span className="wifi-icon"></span>
          <span>Connected</span>
        </div>
        <div>© 2026 CuitBox. All rights reserved.</div>
      </div>
    </div>
  );
}
