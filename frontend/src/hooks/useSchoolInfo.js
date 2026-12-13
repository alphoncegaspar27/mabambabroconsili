import { useCallback, useEffect, useState } from "react";
import api from "../api/client";

export default function useSchoolInfo() {
  const [school, setSchool] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data } = await api.get("info/");
      setSchool(Array.isArray(data) ? data[0] || null : data);
    } catch {
      setSchool(null);
      setError("School information is currently unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { school, loading, error, reload };
}
