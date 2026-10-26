import { useState } from "react";
import { bookingAPI, paymentAPI, sessionAPI } from "../services/api.js";

export function usePhotoboxWorkflow() {
  const [state, setState] = useState({
    step: "idle",
    bookingId: null,
    booking: null,
    paymentId: null,
    payment: null,
    sessionId: null,
    printOptions: [],
    frames: [],
    categories: [],
    filters: [],
    error: null,
    loading: false,
    mockMode: false,
  });

  // STEP 1 - VERIFY BOOKING
  const verifyBooking = async (bookingCodeOrQR) => {
    setState((prev) => ({
      ...prev,
      step: "verifying",
      loading: true,
      error: null,
    }));

    try {
      console.log("🔍 Verifying booking:", bookingCodeOrQR);

      // Run API requests in parallel to eliminate waterfall delay
      const [bookingResult, printOptionsResult, framesResult] = await Promise.all([
        bookingAPI.verifyBooking({ booking_code: bookingCodeOrQR }),
        bookingAPI.getPrintOptions(bookingCodeOrQR),
        bookingAPI.getFrames()
      ]);

      const bookingId = bookingResult.booking?.id || bookingResult.data?.booking_id || bookingResult.booking?.booking_code;

      if (!bookingId) {
        throw new Error("Booking tidak ditemukan");
      }

      const printOptions = printOptionsResult.print_options || printOptionsResult.data || [];
      const frames = framesResult.frames || framesResult.data || [];
      const categories = framesResult.categories || [];
      const filters = framesResult.filters || [];

      setState((prev) => ({
        ...prev,
        step: "verified",
        bookingId,
        booking: bookingResult.booking || bookingResult.data,
        printOptions,
        frames,
        categories,
        filters,
        loading: false,
      }));

      return {
        bookingId,
        booking: bookingResult.booking || bookingResult.data,
        printOptions,
        frames,
        filters,
      };
    } catch (error) {
      console.error(error);

      setState((prev) => ({
        ...prev,
        step: "error",
        error: error.message,
        loading: false,
      }));

      throw error;
    }
  };

  const createWalkinBooking = async () => {
    setState((prev) => ({
      ...prev,
      loading: true,
      error: null,
    }));

    try {
      console.log("⚡ Creating walk-in booking...");
      const result = await bookingAPI.createWalkinBooking();
      const bookingCode = result.booking?.booking_code || result.data?.booking_code;

      if (!bookingCode) {
        throw new Error("Gagal membuat walk-in booking.");
      }

      const verifyResult = await verifyBooking(bookingCode);
      return {
        bookingCode,
        ...verifyResult
      };
    } catch (error) {
      console.error(error);
      setState((prev) => ({
        ...prev,
        step: "error",
        error: error.message,
        loading: false,
      }));
      throw error;
    }
  };

  // STEP 2 - GENERATE PAYMENT QR (BAYAR.GG)
  const generatePaymentQR = async (printOptionId) => {
    setState((prev) => ({
      ...prev,
      step: "paying",
      loading: true,
      error: null,
    }));

    try {
      const activeBookingId = state.bookingId || state.booking?.id || state.booking?.booking_code;
      const result = await paymentAPI.generateQR({
        booking_id: activeBookingId,
        print_option_id: printOptionId,
      });

      const payment = result.payment || result.data?.payment || null;
      const paymentId = payment?.id || result.payment_id || result.data?.payment_id || result.id;
      const qrUrl = result.qr_url || result.qr_code || result.data?.qr_url || result.data?.qr_code || "";
      const qrString = result.qr_string || result.data?.qr_string || "";
      const qrCode = qrUrl || qrString;

      setState((prev) => ({
        ...prev,
        paymentId,
        payment,
        loading: false,
      }));

      return {
        paymentId,
        payment,
        qr_url: qrUrl,
        qr_code: qrCode,
        qr_string: qrString,
        invoice_id: result.invoice_id || result.data?.invoice_id,
        payment_page: result.payment_page || result.data?.payment_page,
        message: result.message,
        ...result,
      };
    } catch (error) {
      setState((prev) => ({
        ...prev,
        step: "error",
        error: error.message,
        loading: false,
      }));

      throw error;
    }
  };

  // STEP 3 - CHECK PAYMENT STATUS (BAYAR.GG)
  const checkPaymentStatus = async (paymentId) => {
    try {
      const result = await paymentAPI.getPaymentStatus(paymentId);
      const payment = result.payment || result.data?.payment || null;
      const status = payment?.status || result.status || "pending";
      const nextStep = result.next_step || result.data?.next_step || "choose_frame";

      return {
        status,
        isPaid: status === "paid" || status === "settlement",
        payment,
        nextStep,
        raw: result,
        toString: () => status,
        valueOf: () => status,
      };
    } catch (error) {
      // Re-throw so callers can decide whether to handle or catch silently
      throw error;
    }
  };

  // SIMULATE PAYMENT SUCCESS FOR DEV MODE
  const simulatePaymentSuccess = async (paymentId) => {
    try {
      await paymentAPI.midtransCallback({
        order_id: paymentId || state.paymentId,
        transaction_status: "settlement",
      });
    } catch (error) {
      console.error("Simulating payment success failed:", error);
      throw error;
    }
  };

  // STEP 4 - START SESSION
  const startSession = async (frameId, filterId) => {
    setState((prev) => ({
      ...prev,
      step: "processing",
      loading: true,
      error: null,
    }));

    try {
      const result = await sessionAPI.startSession({
        booking_id: state.bookingId,
        frame_id: frameId,
        filter_id: filterId,
      });

      const sessionId = result.session?.id || result.data?.session_id;

      if (!sessionId) {
        throw new Error("Session gagal dibuat");
      }

      setState((prev) => ({
        ...prev,
        sessionId,
        loading: false,
      }));

      return {
        sessionId,
        session: result.session || result.data,
      };
    } catch (error) {
      setState((prev) => ({
        ...prev,
        step: "error",
        error: error.message,
        loading: false,
      }));

      throw error;
    }
  };

  // STEP 5 - UPLOAD PHOTOS
  const uploadSessionFiles = async (
    finalImage,
    capturedPhotos,
    livePhotos,
    finalVideoTransition,
    finalVideoLoop
  ) => {
    setState((prev) => ({
      ...prev,
      step: "uploading",
      loading: true,
      error: null,
    }));

    try {
      const result = await sessionAPI.uploadSessionFiles(
        state.sessionId,
        finalImage,
        capturedPhotos,
        livePhotos,
        finalVideoTransition,
        finalVideoLoop
      );

      setState((prev) => ({
        ...prev,
        loading: false,
      }));

      return result;
    } catch (error) {
      setState((prev) => ({
        ...prev,
        step: "error",
        error: error.message,
        loading: false,
      }));

      throw error;
    }
  };

  // STEP 6 - SAVE EMAIL
  const sendSessionEmail = async (email) => {
    setState((prev) => ({
      ...prev,
      loading: true,
      error: null,
    }));

    try {
      const result = await sessionAPI.sendEmail(state.sessionId, email);
      setState((prev) => ({
        ...prev,
        loading: false,
      }));
      return result;
    } catch (error) {
      setState((prev) => ({
        ...prev,
        step: "error",
        error: error.message,
        loading: false,
      }));
      throw error;
    }
  };

  // STEP 7 - COMPLETE SESSION
  const completeSession = async () => {
    setState((prev) => ({
      ...prev,
      loading: true,
      error: null,
    }));

    try {
      const result = await sessionAPI.completeSession(state.sessionId);

      setState((prev) => ({
        ...prev,
        step: "complete",
        loading: false,
      }));

      return result;
    } catch (error) {
      setState((prev) => ({
        ...prev,
        step: "error",
        error: error.message,
        loading: false,
      }));

      throw error;
    }
  };

  const reset = () => {
    setState({
      step: "idle",
      bookingId: null,
      booking: null,
      paymentId: null,
      payment: null,
      sessionId: null,
      printOptions: [],
      frames: [],
      categories: [],
      filters: [],
      error: null,
      loading: false,
      mockMode: false,
    });
  };

  return {
    ...state,

    verifyBooking,
    createWalkinBooking,
    generatePaymentQR,
    checkPaymentStatus,
    simulatePaymentSuccess,
    startSession,
    uploadSessionFiles,
    sendSessionEmail,
    completeSession,
    reset,
  };
}
