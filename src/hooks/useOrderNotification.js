import { useCallback, useEffect, useRef, useState } from "react";

import { getOrderNotification, resendOrderNotification } from "../api/orders";
import { adminActionError } from "./useAdminOrderActions";

/** ADMIN: aviso de encomenda do pedido e reenvio (um por vez). */
export default function useOrderNotification(orderId) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState(null);
  const lockedRef = useRef(false);

  const loadNotification = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      setData(await getOrderNotification(orderId));
    } catch (err) {
      console.error(err);
      setError(adminActionError(err));
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    loadNotification();
  }, [loadNotification]);

  const resend = useCallback(async () => {
    if (lockedRef.current) return false;

    lockedRef.current = true;
    setResending(true);
    setError(null);

    try {
      setData(await resendOrderNotification(orderId));
      return true;
    } catch (err) {
      console.error(err);
      setError(adminActionError(err));
      return false;
    } finally {
      lockedRef.current = false;
      setResending(false);
    }
  }, [orderId]);

  return { data, loading, resending, error, loadNotification, resend };
}
