// Students do not use the platform yet: only admins and teachers sign in.
// To open it later set STUDENT_ACCESS=open on the server (and VITE_STUDENT_ACCESS=open on the frontend).
export const studentAccessOpen = () => process.env.STUDENT_ACCESS === "open";

export const STUDENT_CLOSED_MESSAGE = "Student sign-in is not open yet. Please ask your school.";
