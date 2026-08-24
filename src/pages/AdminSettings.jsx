import { useState, useEffect, useRef } from 'react';
import { CONFIG } from '../config.js';
import DslrLiveView from '../components/DslrLiveView.jsx';

export default function AdminSettings({ onSave, onCancel }) {
  const [devices, setDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState('');
  const [stream, setStream] = useState(null);
  const [error, setError] = useState(null);
  const [liveViewStarting, setLiveViewStarting] = useState(false);
  const [orientation, setOrientation] = useState(() => {
    return localStorage.getItem('camera_orientation') || 'landscape';
  });
  const [rotation, setRotation] = useState(() => {
    return localStorage.getItem('camera_rotation') || '0';
  });
  const [mirror, setMirror] = useState(() => {
    return localStorage.getItem('camera_mirror') !== 'false';
  });
  const videoRef = useRef(null);

  const containerRef = useRef(null);
  const [containerSize, setContainerSize] = useState({ width: 640, height: 480 });

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (let entry of entries) {
        setContainerSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height
        });
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const getRotationStyle = () => {
    const mirrorTransform = mirror ? ' scaleX(-1)' : '';

    if (!rotation || rotation === '0') {
      return { 
        width: '100%', 
        height: '100%', 
        objectFit: 'cover',
        transform: mirror ? 'scaleX(-1)' : 'none'
      };
    }
    
    if (rotation === '90' || rotation === '270') {
      return {
        position: 'absolute',
        top: '50%',
        left: '50%',
        width: `${containerSize.height}px`,
        height: `${containerSize.width}px`,
        transform: `translate(-50%, -50%) rotate(${rotation}deg)${mirrorTransform}`,
        objectFit: 'cover'
      };
    }
    
    if (rotation === '180') {
      return {
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        transform: `rotate(180deg)${mirrorTransform}`
      };
    }
    
    return { 
      width: '100%', 
      height: '100%', 
      objectFit: 'cover',
      transform: mirror ? 'scaleX(-1)' : 'none'
    };
  };

  // Fetch camera list
  useEffect(() => {
    // Request permission first to unlock device labels (e.g. DigiCamControl Virtual Camera)
    navigator.mediaDevices.getUserMedia({ video: true })
      .then((tempStream) => {
        // Immediately stop the track so we don't lock the camera resource
        tempStream.getTracks().forEach(track => track.stop());
        return navigator.mediaDevices.enumerateDevices();
      })
      .catch(() => {
        // Fallback to direct enumeration if permission is denied/fails
        return navigator.mediaDevices.enumerateDevices();
      })
      .then((allDevices) => {
        const videoDevices = allDevices.filter(d => d.kind === 'videoinput');
        setDevices(videoDevices);
        
        // Load saved device or default to first
        const saved = localStorage.getItem('kiosk_camera_device_id');
        if (saved && (saved === 'dslr_liveview' || saved === 'laptop_camera' || videoDevices.some(d => d.deviceId === saved))) {
          setSelectedDevice(saved);
        } else if (videoDevices.length > 0) {
          setSelectedDevice(videoDevices[0].deviceId);
        }
      })
      .catch((err) => {
        setError('Gagal membaca daftar kamera: ' + err.message);
      });
  }, []);

  // Sync stream to video ref
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  // Start camera preview when selected device changes
  useEffect(() => {
    if (!selectedDevice) return;

    if (selectedDevice === 'dslr_liveview') {
      setStream(null);
      setError(null);
      setLiveViewStarting(false);
      return;
    }

    let activeStream = null;

    const constraints = {
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 }
      },
      audio: false
    };

    if (selectedDevice === 'laptop_camera') {
      constraints.video.facingMode = 'user';
    } else {
      constraints.video.deviceId = { exact: selectedDevice };
    }

    navigator.mediaDevices.getUserMedia(constraints)
      .then((mediaStream) => {
        activeStream = mediaStream;
        setStream(mediaStream);
        setError(null);
      })
      .catch((err) => {
        setError('Gagal mengakses kamera fisik ini: ' + err.message);
      });

    return () => {
      if (activeStream) {
        activeStream.getTracks().forEach(t => t.stop());
      }
    };
  }, [selectedDevice]);

  // NOTE: retry/reconnect loop untuk live view sudah ditangani langsung di
  // dalam komponen <DslrLiveView> (lihat src/components/DslrLiveView.jsx),
  // jadi tidak perlu ada watchdog terpisah lagi di sini.

  const handleSave = () => {
    localStorage.setItem('kiosk_camera_device_id', selectedDevice);
    localStorage.setItem('camera_orientation', orientation);
    localStorage.setItem('camera_rotation', rotation);
    localStorage.setItem('camera_mirror', mirror ? 'true' : 'false');
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
    }
    onSave(selectedDevice);
  };

  const handleCancel = () => {
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
    }
    onCancel();
  };



  return (
    <div className="admin-settings-container" style={{
      width: '100vw',
      height: '100vh',
      background: '#0f172a',
      color: '#ffffff',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      fontFamily: 'sans-serif',
      boxSizing: 'border-box',
      padding: '40px'
    }}>
      <div style={{
        background: '#1e293b',
        borderRadius: '24px',
        padding: '32px',
        maxWidth: '960px',
        width: '100%',
        boxShadow: '0 25px 50px rgba(0,0,0,0.3)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch'
      }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <h2 style={{ margin: '0 0 8px 0', fontSize: '24px', fontWeight: '800', color: '#e2f952', letterSpacing: '0.5px' }}>KIOSK SETUP & ADMIN</h2>
          <p style={{ margin: '0', fontSize: '14px', color: '#94a3b8' }}>Konfigurasi sumber kamera, orientasi layar, dan rotasi video stream</p>
        </div>

        {/* Error message */}
        {error && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid #ef4444',
            color: '#f87171',
            borderRadius: '12px',
            padding: '12px 16px',
            fontSize: '14px',
            width: '100%',
            marginBottom: '20px',
            boxSizing: 'border-box'
          }}>
            ⚠️ {error}
          </div>
        )}

        {/* Two Column Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '32px', alignItems: 'center' }}>
          {/* Left Column - Controls */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Camera Selector */}
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#94a3b8', marginBottom: '8px' }}>
                Pilih Sumber Kamera Kiosk:
              </label>
              <select
                value={selectedDevice}
                onChange={(e) => setSelectedDevice(e.target.value)}
                style={{
                  width: '100%',
                  padding: '14px',
                  borderRadius: '12px',
                  border: '2px solid #334155',
                  background: '#0f172a',
                  color: '#ffffff',
                  fontSize: '15px',
                  fontWeight: '600',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="dslr_liveview">DSLR Live View (via digiCamControl)</option>
                <option value="laptop_camera">Kamera Laptop (Webcam Bawaan)</option>
                {devices.map((device, idx) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>

            {/* Camera Orientation Selector */}
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#94a3b8', marginBottom: '8px' }}>
                Pilih Orientasi Layar Kamera:
              </label>
              <select
                value={orientation}
                onChange={(e) => setOrientation(e.target.value)}
                style={{
                  width: '100%',
                  padding: '14px',
                  borderRadius: '12px',
                  border: '2px solid #334155',
                  background: '#0f172a',
                  color: '#ffffff',
                  fontSize: '15px',
                  fontWeight: '600',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="landscape">Landscape (Lanskap - 4:3)</option>
                <option value="portrait">Portrait (Potret - 3:4)</option>
              </select>
            </div>

            {/* Camera Rotation Selector */}
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#94a3b8', marginBottom: '8px' }}>
                Putar Live View Kamera (Rotasi):
              </label>
              <select
                value={rotation}
                onChange={(e) => setRotation(e.target.value)}
                style={{
                  width: '100%',
                  padding: '14px',
                  borderRadius: '12px',
                  border: '2px solid #334155',
                  background: '#0f172a',
                  color: '#ffffff',
                  fontSize: '15px',
                  fontWeight: '600',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="0">0° (Normal)</option>
                <option value="90">90° CW (Putar Kanan)</option>
                <option value="180">180° (Terbalik)</option>
                <option value="270">90° CCW / 270° (Putar Kiri)</option>
              </select>
            </div>

            {/* Mirror Option Selector */}
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#94a3b8', marginBottom: '8px' }}>
                Mode Cermin (Mirror Live View):
              </label>
              <select
                value={mirror ? 'true' : 'false'}
                onChange={(e) => setMirror(e.target.value === 'true')}
                style={{
                  width: '100%',
                  padding: '14px',
                  borderRadius: '12px',
                  border: '2px solid #334155',
                  background: '#0f172a',
                  color: '#ffffff',
                  fontSize: '15px',
                  fontWeight: '600',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="true">Mirror (Efek Kaca - Direkomendasikan)</option>
                <option value="false">Normal (Tidak Mirror / Hasil Asli Kamera)</option>
              </select>
            </div>

            {/* Buttons */}
            <div style={{ display: 'flex', gap: '16px', marginTop: '8px' }}>
              <button
                onClick={handleSave}
                style={{
                  flex: 1,
                  padding: '14px 0',
                  borderRadius: '12px',
                  border: 'none',
                  background: '#e2f952',
                  color: '#0f172a',
                  fontSize: '15px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  boxShadow: '0 8px 20px rgba(226,249,82,0.25)',
                  transition: 'all 0.2s'
                }}
              >
                Simpan
              </button>
              <button
                onClick={handleCancel}
                style={{
                  padding: '14px 24px',
                  borderRadius: '12px',
                  border: '2px solid #334155',
                  background: 'transparent',
                  color: '#94a3b8',
                  fontSize: '15px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                Batal
              </button>
            </div>
          </div>

          {/* Right Column - Live Preview Monitor */}
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
            <div 
              ref={containerRef}
              style={{
                position: 'relative',
                width: '100%',
                maxWidth: orientation === 'portrait' ? '225px' : '300px',
                aspectRatio: orientation === 'portrait' ? '3/4' : '4/3',
                background: '#000000',
                borderRadius: '16px',
                overflow: 'hidden',
                border: '3px solid #334155',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                transition: 'all 0.3s ease',
                boxShadow: '0 15px 35px rgba(0,0,0,0.4)'
              }}
            >
              {selectedDevice === 'dslr_liveview' ? (
                liveViewStarting ? (
                  <div style={{ color: '#64748b', fontSize: '13px' }}>Menghubungkan ke DSLR Live View...</div>
                ) : (
                  <DslrLiveView style={getRotationStyle()} />
                )
              ) : stream ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  style={getRotationStyle()}
                />
              ) : (
                <div style={{ color: '#64748b', fontSize: '13px' }}>Kamera tidak aktif</div>
              )}
              <div style={{
                position: 'absolute',
                top: '12px',
                left: '12px',
                background: 'rgba(0,0,0,0.6)',
                padding: '4px 10px',
                borderRadius: '20px',
                fontSize: '10px',
                fontWeight: '800',
                letterSpacing: '1px',
                color: '#e2f952',
                zIndex: 10
              }}>
                LIVE MONITOR
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
