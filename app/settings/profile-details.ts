export const profileStorageKey = "usebydev.profile.v1";

export const emptyProfile = { firstName: "", lastName: "", username: "", email: "", photo: "" };
export type ProfileDetails = typeof emptyProfile;

export function saveProfile(profile: ProfileDetails) {
  localStorage.setItem(profileStorageKey, JSON.stringify(profile));
}

export function loadProfile(): ProfileDetails {
  try {
    const saved: Partial<ProfileDetails> = JSON.parse(localStorage.getItem(profileStorageKey) ?? "{}");
    return {
      firstName: typeof saved?.firstName === "string" ? saved.firstName : "",
      lastName: typeof saved?.lastName === "string" ? saved.lastName : "",
      username: typeof saved?.username === "string" ? saved.username : "",
      email: typeof saved?.email === "string" ? saved.email : "",
      photo: typeof saved?.photo === "string" && saved.photo.startsWith("data:image/jpeg;base64,") ? saved.photo : "",
    };
  } catch {
    return emptyProfile;
  }
}
