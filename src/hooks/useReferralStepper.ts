/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import Cookies from "js-cookie";
import debounce from "lodash/debounce";
import { OtpService } from "@/services/otp.service";
import { validateReferalCode } from "@/services/referrer.service";
import { z } from "zod";
import i18n from "@/libs/i18n";

const t = i18n.t.bind(i18n);

export type FormData = {
  firstName: string;
  lastName: string;
  phone?: string;
  email: string;
  zip: string;
  referralCode?: string;
  supermarket?: string;
  smsConsent: boolean;
  otp: string;
};

const createSchema = (omitEmailAndZip = false, nameEmailPhoneOnly = false): z.ZodType<FormData> => z
  .object({
    firstName: z
      .string()
      .min(1, { message: t("form.errors.firstName.required") })
      .max(50, { message: t("form.errors.firstName.max") }),
    lastName: nameEmailPhoneOnly ? z.string() : z
      .string()
      .min(1, { message: t("form.errors.lastName.required") })
      .max(50, { message: t("form.errors.lastName.max") }),
    phone: z.string().optional(),
    email: nameEmailPhoneOnly ? z.string().trim().pipe(z.union([z.literal(""), z.string().email({ message: t("form.errors.email") })])) : omitEmailAndZip ? z.string() : z.string().trim().email({ message: t("form.errors.email") }),
    zip: omitEmailAndZip && !nameEmailPhoneOnly ? z.string() : z.string().regex(/^\d{5}$/, { message: t("form.errors.zip") }),
    referralCode: z.string().optional(),
    supermarket: z.string().optional(),
    smsConsent: z.boolean(),
    otp: z.string(),
  })
  .superRefine((data, ctx) => {
    const phone = data.phone || "";
    const hasPhone = phone.trim().length > 0;
    const validPhone = /^\(\d{3}\) \d{3}-\d{4}$/.test(phone);

    if (data.smsConsent && !validPhone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: t("form.errors.phoneRequiredIfSms"),
      });
      return;
    }

    if (!data.smsConsent && hasPhone && !validPhone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: t("form.errors.phone"),
      });
    }
  });

export const schema = createSchema();

const OTP_COOLDOWN = 120;
const FORM_COOKIE_KEY = "referral-form-data";

const debouncedSetCookie = debounce((data: FormData) => {
  Cookies.set(FORM_COOKIE_KEY, JSON.stringify(data), { expires: 7 });
}, 400);

export function useReferralStepper(
  defaultReferralCode = "",
  defaultStoreName = "",
  onSubmit: (data: FormData) => void,
  storeId = "",
  omitEmailAndZip = false,
  allowGenericRegistration = false,
  nameEmailPhoneOnly = false
) {
  const [activeStep, setActiveStep] = useState(0);
  const [otpSent, setOtpSent] = useState(false);
  const [isLoadingOtp, setIsLoadingOtp] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [isValidatingOtp, setIsValidatingOtp] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [resendError, setResendError] = useState<string | null>(null);
  const [referralError, setReferralError] = useState<string | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState<number | undefined>(undefined);
  const [locked, setLocked] = useState<boolean | undefined>(false);
  const [resendLeft, setResendLeft] = useState<number | undefined>(undefined);
  const [success, setSuccess] = useState(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const [otp, setOtp] = useState("");
  const sendingOtpRef = useRef(false);
  const verifyingOtpRef = useRef(false);

  const cookieData = (() => {
    try {
      const raw = Cookies.get(FORM_COOKIE_KEY);
      return raw ? (JSON.parse(raw) as Partial<FormData>) : {};
    } catch {
      return {};
    }
  })();

  const form = useForm<FormData>({
    resolver: zodResolver(createSchema(omitEmailAndZip, nameEmailPhoneOnly)),
    mode: "onBlur",
    defaultValues: {
      firstName: nameEmailPhoneOnly ? [cookieData.firstName, cookieData.lastName].filter(Boolean).join(" ") : cookieData.firstName || "",
      lastName: nameEmailPhoneOnly ? "" : cookieData.lastName || "",
      phone: cookieData.phone || "",
      email: cookieData.email || "",
      zip: cookieData.zip || "",
      referralCode: cookieData.referralCode || defaultReferralCode,
      supermarket: cookieData.supermarket || defaultStoreName,
      smsConsent: cookieData.smsConsent ?? false,
      otp: cookieData.otp || "",
    },
  });

  const {
    setValue,
    getValues,
    trigger,
    formState: { errors },
    watch,
  } = form;

  useEffect(() => {
    const subscription = watch((data) => {
      debouncedSetCookie({
        firstName: data.firstName || "",
        lastName: data.lastName || "",
        phone: data.phone || "",
        email: data.email || "",
        zip: data.zip || "",
        referralCode: data.referralCode,
        supermarket: data.supermarket,
        smsConsent: data.smsConsent ?? true,
        otp: data.otp || "",
      });
    });

    return () => {
      subscription.unsubscribe();
      debouncedSetCookie.cancel();
    };
  }, [watch]);

  useEffect(() => {
    if (activeStep === 0) {
      setAttemptsLeft(undefined);
      setResendError(null);
      setResendTimer(0);
      setLocked(false);
    }
  }, [activeStep]);

  const clearFormCookies = useCallback(() => {
    Cookies.remove(FORM_COOKIE_KEY);
  }, []);

  const referralValidation = useMutation({
    mutationFn: validateReferalCode,
  });

  const validateReferralCodeMutation = useCallback(
    async (referralCode: string) => {
      const response = await referralValidation.mutateAsync(referralCode);
      const valid = response?.valid ?? false;

      if (!valid) {
        setReferralError(t("referral.errorInvalid"));
      } else {
        setReferralError(null);
      }

      return { valid };
    },
    [referralValidation]
  );

  const isValidatingReferral = referralValidation.isPending;

  const handeSetOtp = useCallback(
    (value: string) => {
      setOtp(value);
      setValue("otp", value, { shouldValidate: true });
    },
    [setValue]
  );

  const handleSendOtp = useCallback(async () => {
    if (sendingOtpRef.current) return false;
    setResendError(null);
    setAttemptsLeft(undefined);
    setLocked(undefined);
    setResendLeft(undefined);
    setSuccess(false);

    const phoneFormatted = getValues("phone") || "";
    if (!phoneFormatted) {
      setResendError(t("form.errors.phoneRequiredIfSms"));
      return false;
    }

    const phone = phoneFormatted.replace(/\D/g, "");
    if (phone.length !== 10) {
      setResendError(t("form.errors.phone"));
      return false;
    }

    const phoneWithCode = `+1${phone}`;

    const otpService = new OtpService();
    sendingOtpRef.current = true;
    setIsLoadingOtp(true);
    setIsResending(true);
    try {
      const response = await otpService.sendOtp({
        phone: phoneWithCode,
        channel: "sms",
        storeId: storeId || (allowGenericRegistration ? undefined : getValues("supermarket")) || undefined,
        // ponytail: sólo esta landing sale por el shortcode 912608 (certificación T-Mobile).
        shortcode: typeof window !== "undefined" && window.location.pathname.startsWith("/win-a-weekly-tv"),
      });
      if (!response.success) {
        throw { response: { data: { ...response.data, error: response.message } } };
      }
      handeSetOtp("");
      setOtpSent(true);
      setResendTimer(response.data?.secondsLeft ?? OTP_COOLDOWN);
      setAttemptsLeft(response.data?.attemptsLeft);
      setResendLeft(response.data?.resendLeft);
      setLocked(response.data?.locked);
      return true;
    } catch (err: any) {
      setResendError(err?.response?.data?.error || err?.response?.data?.message || err?.message || "OTP validation failed");
      setAttemptsLeft(err?.response?.data?.attemptsLeft);
      setLocked(err?.response?.data?.locked);
      setResendLeft(err?.response?.data?.resendLeft);
      const wait = err?.response?.data?.secondsLeft ?? err?.response?.data?.cooldown;
      if (typeof wait === "number") setResendTimer(wait);
      return false;
    } finally {
      sendingOtpRef.current = false;
      setIsLoadingOtp(false);
      setIsResending(false);
    }
  }, [getValues, storeId, handeSetOtp, allowGenericRegistration]);

  const handleFinalSubmit = useCallback(
    async (data: FormData) => {
      if (sendingOtpRef.current || verifyingOtpRef.current || locked || !/^\d{6}$/.test(data.otp)) return;
      verifyingOtpRef.current = true;
      setResendError(null);
      setIsValidatingOtp(true);
      setSuccess(false);
      try {
        const phone = (data.phone || "").replace(/\D/g, "");
        const response = await new OtpService().verifyOtp({
          phone: `+1${phone}`,
          code: data.otp,
        });
        if (!response.success) {
          throw { response: { data: { error: response.message } } };
        }
        setSuccess(true);
        clearFormCookies();
        onSubmit({ ...data });
      } catch (err: any) {
        setResendError(err?.response?.data?.error || err?.response?.data?.message || err?.message || "OTP validation failed");
        setAttemptsLeft(err?.response?.data?.attemptsLeft);
        setLocked(err?.response?.data?.locked);
      } finally {
        verifyingOtpRef.current = false;
        setIsValidatingOtp(false);
      }
    },
    [onSubmit, clearFormCookies, locked]
  );

  useEffect(() => {
    if (resendTimer > 0) {
      timerRef.current = setInterval(() => {
        setResendTimer((prev) => {
          if (prev <= 1 && timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          return prev - 1;
        });
      }, 1000);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [resendTimer]);

  return {
    activeStep,
    setActiveStep,
    otp,
    handeSetOtp,
    otpSent,
    isLoadingOtp,
    isResending,
    resendTimer,
    resendError,
    validateReferralCodeMutation,
    referralValidation,
    isValidatingReferral,
    isValidatingOtp,
    form,
    errors,
    trigger,
    getValues,
    setValue,
    handleSendOtp,
    handleFinalSubmit,
    referralError,
    setReferralError,
    attemptsLeft,
    locked,
    resendLeft,
    success,
    clearFormCookies,
  };
}
