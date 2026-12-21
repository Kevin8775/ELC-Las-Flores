import { Resend } from "resend";

const resend = process.env.RESEND_API_KEY
  ? new Resend(process.env.RESEND_API_KEY)
  : null;

const FROM = process.env.EMAIL_FROM ?? "ELC Las Flores <onboarding@resend.dev>";
const TO = "fermar8775@gmail.com";

export async function sendNewTestimonialNotification(nombre: string) {
  if (!resend) return;

  await resend.emails.send({
    from: FROM,
    to: TO,
    subject: `Nuevo testimonio de ${nombre}`,
    html: `<p>Se ha recibido un nuevo testimonio de <strong>${nombre}</strong>.</p>
<p>Revisalo en el panel de administración: <a href="https://elc-las-flores.netlify.app/testimonios">Admin Testimonios</a></p>`,
  });
}

export async function sendNewCommentNotification(correo: string) {
  if (!resend) return;

  await resend.emails.send({
    from: FROM,
    to: TO,
    subject: `Nuevo comentario de ${correo}`,
    html: `<p>Se ha recibido un nuevo comentario de <strong>${correo}</strong>.</p>
<p>Revisalo en el panel de administración: <a href="https://elc-las-flores.netlify.app/comentarios">Admin Comentarios</a></p>`,
  });
}

export async function sendPasswordResetEmail(email: string, resetUrl: string) {
  if (!resend) return;

  await resend.emails.send({
    from: FROM,
    to: email,
    subject: "Recuperacion de contrasena - ELC Las Flores",
    html: `<p>Se ha solicitado la recuperacion de la contrasena para <strong>${email}</strong>.</p>
<p>Revisa tu correo para restablecerla: <a href="${resetUrl}">Restablecer contrasena</a></p>`,
  });
}
