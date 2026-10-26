import { CONFIG, ENDPOINTS } from "../config.js";

const API_BASE = CONFIG.API_URL;

class ApiClient {
  async request(endpoint, options = {}) {
    const url = `${API_BASE}${endpoint}`;
    const defaultOptions = {
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
        ...(options.headers || {}),
      },
      ...options,
    };

    try {
      const response = await fetch(url, defaultOptions);

      if (!response.ok) {
        let errorMessage = `API Error: ${response.status} ${response.statusText}`;
        try {
          const errorJson = await response.json();
          if (errorJson?.messages?.error) {
            errorMessage = errorJson.messages.error;
          } else if (errorJson?.message) {
            errorMessage = errorJson.message;
          } else if (errorJson?.error) {
            errorMessage = typeof errorJson.error === 'string' ? errorJson.error : JSON.stringify(errorJson.error);
          }
        } catch (_) {}
        throw new Error(errorMessage);
      }

      return await response.json();
    } catch (error) {
      console.error("API Request Error:", error);
      throw error;
    }
  }

  // GET request
  async get(endpoint, options = {}) {
    return this.request(endpoint, {
      method: "GET",
      ...options,
    });
  }

  // POST request
  async post(endpoint, data, options = {}) {
    return this.request(endpoint, {
      method: "POST",
      body: JSON.stringify(data),
      ...options,
    });
  }

  // PUT request
  async put(endpoint, data, options = {}) {
    return this.request(endpoint, {
      method: "PUT",
      body: JSON.stringify(data),
      ...options,
    });
  }

  // DELETE request
  async delete(endpoint, options = {}) {
    return this.request(endpoint, {
      method: "DELETE",
      ...options,
    });
  }

  // Upload file (multipart/form-data)
  async uploadFile(endpoint, formData) {
    const url = `${API_BASE}${endpoint}`;
    const response = await fetch(url, {
      method: "POST",
      body: formData,
      headers: {
        "Accept": "application/json",
      },
      // Don't set Content-Type header for FormData (browser will set it automatically with boundary)
    });

    if (!response.ok) {
      throw new Error(`Upload Error: ${response.status}`);
    }

    return response.json();
  }
}

export const apiClient = new ApiClient();

// ============ BOOKING API ============
export const bookingAPI = {
  // Verify booking dengan booking_code atau qr_code
  verifyBooking: (data) => apiClient.post(ENDPOINTS.BOOKING_VERIFY, data),
  // data: { booking_code: string } atau { qr_code: string }

  // Create dynamic walk-in booking
  createWalkinBooking: () =>
    apiClient.post("/customer/booking/create-walkin", {}),

  // Get print options berdasarkan booking_code
  getPrintOptions: (bookingCode) =>
    apiClient.get(`${ENDPOINTS.PRINT_OPTIONS}?booking_code=${bookingCode}`),

  // Get available frames
  getFrames: () => apiClient.get(ENDPOINTS.FRAMES),
};

// ============ PAYMENT API (BAYAR.GG) ============
export const paymentAPI = {
  // Generate QRIS payment Bayar.gg
  // data: { booking_id: string|number, print_option_id: string|number }
  generateQR: (data) => apiClient.post(ENDPOINTS.PAYMENT_QR, data),

  // Get payment status Bayar.gg
  // URL: /api/payment/{paymentId}/status
  getPaymentStatus: (paymentId) =>
    apiClient.get(ENDPOINTS.PAYMENT_STATUS.replace("{paymentId}", paymentId)),

  // Midtrans callback handler
  midtransCallback: (data) => apiClient.post(ENDPOINTS.PAYMENT_CALLBACK, data),
};

// ============ SESSION API ============
export const sessionAPI = {
  // Start a session
  startSession: (data) => apiClient.post(ENDPOINTS.SESSION_START, data),
  // data: { booking_id: number, frame_id: number, filter_id: number }

  async uploadSessionFiles(
    sessionId,
    finalImage,
    capturedPhotos,
    livePhotos,
    finalVideoTransition,
    finalVideoLoop
  ) {
    const formData = new FormData();

    // photostrip final
    formData.append("final_image", finalImage);

    // compiled final video (transition)
    if (finalVideoTransition) {
      const ext = finalVideoTransition.type && finalVideoTransition.type.includes("mp4") ? "mp4" : "webm";
      const file =
        finalVideoTransition instanceof File
          ? finalVideoTransition
          : new File([finalVideoTransition], `final_video_transition.${ext}`, {
              type: finalVideoTransition.type || `video/${ext}`,
            });
      formData.append("final_video_transition", file);
    }

    // compiled final video (loop)
    if (finalVideoLoop) {
      const ext = finalVideoLoop.type && finalVideoLoop.type.includes("mp4") ? "mp4" : "webm";
      const file =
        finalVideoLoop instanceof File
          ? finalVideoLoop
          : new File([finalVideoLoop], `final_video_loop.${ext}`, {
              type: finalVideoLoop.type || `video/${ext}`,
            });
      formData.append("final_video_loop", file);
    }

    // 10 hasil capture
    capturedPhotos.forEach((photo, index) => {
      const file =
        photo instanceof File
          ? photo
          : new File([photo], `capture_${index + 1}.jpg`, {
              type: photo.type || "image/jpeg",
            });
      formData.append("captured_photos[]", file);
    });

    const result = await apiClient.uploadFile(
      ENDPOINTS.SESSION_UPLOAD.replace("{sessionId}", sessionId),
      formData,
    );

    return result;
  },
  // Send session result via email
  sendEmail: (sessionId, email) =>
    apiClient.post(ENDPOINTS.SESSION_EMAIL.replace("{sessionId}", sessionId), {
      email,
    }),

  // Complete session
  completeSession: (sessionId) =>
    apiClient.post(
      ENDPOINTS.SESSION_COMPLETE.replace("{sessionId}", sessionId),
      {},
    ),
};

// ============ COMBINED WORKFLOW API ============
export const photoboxAPI = {
  // Full workflow: verify -> get options -> get frames -> etc
  async completeWorkflow(
    bookingData,
    printOptionId,
    frameId,
    filterId,
    photoFiles,
    email,
  ) {
    try {
      // 1. Verify booking
      const bookingResult = await bookingAPI.verifyBooking(bookingData);
      const bookingId = bookingResult.data?.booking_id;

      if (!bookingId) throw new Error("Invalid booking");

      // 2. Generate payment QR
      const paymentResult = await paymentAPI.generateQR({
        booking_id: bookingId,
        print_option_id: printOptionId,
      });
      const paymentId = paymentResult.data?.payment_id;

      // 3. Start session
      const sessionResult = await sessionAPI.startSession({
        booking_id: bookingId,
        frame_id: frameId,
        filter_id: filterId,
      });
      const sessionId = sessionResult.data?.session_id;

      if (!sessionId) throw new Error("Failed to create session");

      // 4. Upload photos
      if (photoFiles && photoFiles.length > 0) {
        await sessionAPI.uploadSessionFiles(
          sessionId,
          photoFiles.finalImage,
          photoFiles.capturedPhotos,
        );
      }

      // 5. Send email
      if (email) {
        await sessionAPI.sendEmail(sessionId, email);
      }

      // 6. Complete session
      await sessionAPI.completeSession(sessionId);

      return {
        success: true,
        bookingId,
        paymentId,
        sessionId,
      };
    } catch (error) {
      console.error("Workflow error:", error);
      throw error;
    }
  },
};
