export const emptyProfile = { firstName: "", lastName: "", username: "", email: "", photo: "" };
export type ProfileDetails = typeof emptyProfile;
export type ProfileSnapshot = { userId: string; revision: number; details: ProfileDetails };
export type ProfileErrors = Partial<Record<keyof ProfileDetails, string>>;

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
  if (username && !/^[a-z0-9_-]{3,30}$/.test(username)) {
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
