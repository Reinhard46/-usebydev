export const emptyProfile = { firstName: "", lastName: "", username: "", email: "", photo: "" };
export type ProfileDetails = typeof emptyProfile;
export type UsernameMode = "firstName" | "custom";
export type ProfileSnapshot = { userId: string; revision: number; details: ProfileDetails; usernameMode?: UsernameMode };
export type ProfileErrors = Partial<Record<keyof ProfileDetails, string>>;

export const usernamePattern = /^[a-z0-9_-]{3,30}$/;

function usernameSlug(name: string) {
  return name.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "_").slice(0, 30).replace(/^_|_$/g, "");
}

export function suggestUsername({ firstName }: ProfileDetails) {
  const slug = firstName.includes("@") ? "" : usernameSlug(firstName);
  return slug && slug.length < 3 ? slug + "_dev" : slug;
}

export function hasFullNameUsername({ firstName, lastName, username }: ProfileDetails) {
  if (!username || !lastName || firstName.includes("@") || lastName.includes("@")) return false;
  const first = usernameSlug(firstName);
  const last = usernameSlug(lastName);
  if (!first || !last || username === first) return false;
  if (username === usernameSlug(firstName + " " + lastName)) return true;

  // Older suggestions could be saved before the last letter of the first name was entered.
  return first.length >= 4 && username === first.slice(0, -1) + "_" + last;
}

export function profileUsernameMode(profile: ProfileSnapshot): UsernameMode {
  if (profile.usernameMode) return profile.usernameMode;
  // Older profiles didn't record how the handle was chosen. Compare with the saved
  // name once, never with the changing text in the first-name field.
  const { username } = profile.details;
  const first = suggestUsername(profile.details);
  if (!username || username === first || hasFullNameUsername(profile.details)) return "firstName";
  // The first name may already have been shortened or extended in an earlier save.
  const plainName = /^[a-z]{3,30}$/;
  if (plainName.test(first) && plainName.test(username) &&
    (username.startsWith(first) || first.startsWith(username))) return "firstName";
  return "custom";
}

export function profileUsername(base: ProfileSnapshot, details: ProfileDetails, mode: UsernameMode) {
  if (mode === "custom") return details.username;
  const saved = base.details;
  // Leave a pending suggestion out of an unrelated profile update.
  if (saved.username && mode === profileUsernameMode(base) && details.firstName.trim() === saved.firstName &&
    (details.lastName.trim() !== saved.lastName || details.email.trim() !== saved.email || details.photo !== saved.photo)) {
    return saved.username;
  }
  return suggestUsername(details) || saved.username;
}

export function normaliseProfile(details: ProfileDetails): ProfileDetails {
  return {
    firstName: details.firstName.trim(),
    lastName: details.lastName.trim(),
    username: details.username.trim().replace(/^@(?=.)/, "").toLowerCase(),
    email: details.email.trim(),
    photo: details.photo,
  };
}

export function profileErrors(details: ProfileDetails): ProfileErrors {
  const errors: ProfileErrors = {};
  const { firstName, lastName, username, email, photo } = details;
  if (!firstName && !lastName) errors.firstName = "Enter a first or last name for your profile.";
  for (const key of ["firstName", "lastName"] as const) {
    if (details[key].length > 80 || /[\x00-\x1f\x7f]/.test(details[key])) {
      errors[key] = "Use up to 80 characters on one line.";
    }
  }
  if (username && !usernamePattern.test(username)) {
    errors.username = username.includes("@") ? "Enter a username here. Add your email below."
      : "Use 3 to 30 letters, numbers, underscores or hyphens.";
  }
  if (email && (email.length > 254 || !/^[a-z0-9.!#$%&'*+\/=?^_{`|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i.test(email))) {
    errors.email = "Enter a valid email address.";
  }
  if (photo && (photo.length > 512_000 || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo))) {
    errors.photo = "Choose a different photo.";
  }
  return errors;
}
