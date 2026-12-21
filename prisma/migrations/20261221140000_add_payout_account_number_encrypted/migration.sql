-- Flutterwave pays out by account number (it keeps no recipient record), so
-- payout accounts registered with it keep the number, encrypted. Additive
-- and nullable: existing Paystack accounts are unaffected.
ALTER TABLE "ProfessionalPaymentAccount" ADD COLUMN "accountNumberEncrypted" TEXT;
