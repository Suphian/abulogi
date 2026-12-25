import type { User } from "@/domain";

export type Method = "phone" | "staff";

/** Use the same key for attempts with local and international dialling forms. */
export function identityFor(method: Method, value: string) {
  if (method === "staff") {
    const email = value.trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
  }
  const phone = value.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16))
    .replace(/[\s()-]/g, "")
    .replace(/^(\+|00)97[02]0?/, "0");
  return /^05[69]\d{7}$/.test(phone) ? phone : null;
}

/** Only look up a person after verification. Unknown details get the same code flow. */
export function personFor(users: User[], method: Method, identity: string) {
  return users.find(user => {
    const eligible = user.roles.some(role => {
      const mobile = role === "merchant" || role === "driver";
      return method === "phone" ? mobile : !mobile;
    });
    const contact = method === "phone" ? user.phone : user.email;
    return eligible && contact && identityFor(method, contact) === identity;
  });
}
