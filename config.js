// VIRA Ride settings (SETUP.md দেখুন)
window.VIRA_CONFIG = {
  // ১) Database: খালি থাকলে "Demo mode" (data শুধু এই phone-এ)
  SUPABASE_URL: "",   // যেমন: "https://abcdxyz.supabase.co"
  SUPABASE_KEY: "",   // শুধু anon / publishable key। service_role / secret key কখনো নয়।

  // ২) ম্যাপ: geoapify.com থেকে ফ্রি API key নিয়ে এখানে বসান।
  // খালি থাকলে পরীক্ষামূলক ফ্রি সার্ভার ব্যবহার হবে (ব্যবসার কাজে এগুলো নয়)।
  GEOAPIFY_KEY: ""
};
