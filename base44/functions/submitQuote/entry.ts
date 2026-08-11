import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { secrets } from 'base44:runtime';
import nodemailer from 'npm:nodemailer@6.9.9';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const { companyName, yourName, yourEmail, partNumber, drawingUrl } = await req.json();

    if (!companyName || !yourName || !yourEmail || !partNumber) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const transporter = nodemailer.createTransport({
      host: secrets.get("SMTP_HOST"),
      port: parseInt(secrets.get("SMTP_PORT") || "2525"),
      secure: false,
      auth: {
        user: secrets.get("SMTP_USER"),
        pass: secrets.get("SMTP_PASS"),
      },
    });

    const emailBody = `
      <h2>New Quote Request</h2>
      <table style="border-collapse:collapse; width:100%; font-family:sans-serif;">
        <tr><td style="padding:8px 12px; font-weight:bold; background:#f1f5f9;">Company Name</td><td style="padding:8px 12px;">${companyName}</td></tr>
        <tr><td style="padding:8px 12px; font-weight:bold; background:#f1f5f9;">Your Name</td><td style="padding:8px 12px;">${yourName}</td></tr>
        <tr><td style="padding:8px 12px; font-weight:bold; background:#f1f5f9;">Your Email</td><td style="padding:8px 12px;">${yourEmail}</td></tr>
        <tr><td style="padding:8px 12px; font-weight:bold; background:#f1f5f9;">Part Number</td><td style="padding:8px 12px; font-family:monospace; font-size:16px; font-weight:bold;">${partNumber}</td></tr>
        ${drawingUrl ? `<tr><td style="padding:8px 12px; font-weight:bold; background:#f1f5f9;">Customer Drawing</td><td style="padding:8px 12px;"><a href="${drawingUrl}">Download PDF</a></td></tr>` : ''}
      </table>
    `;

    // Build attachments if drawing was uploaded
    const attachments: any[] = [];
    if (drawingUrl) {
      try {
        const pdfRes = await fetch(drawingUrl);
        if (pdfRes.ok) {
          const buffer = await pdfRes.arrayBuffer();
          attachments.push({
            filename: 'customer-drawing.pdf',
            content: Buffer.from(buffer),
          });
        }
      } catch (_) {}
    }

    const fromAddress = `"Roller Screw Configurator" <${secrets.get("SMTP_USER")}@helixlinear.com>`;

    // Internal sales notification
    await transporter.sendMail({
      from: fromAddress,
      to: 'sales@helixlinear.com',
      replyTo: yourEmail,
      subject: `Quote Request from ${companyName} — ${partNumber}`,
      html: emailBody,
      attachments,
    });

    // Confirmation email to the customer
    const confirmBody = `
      <div style="font-family:sans-serif; color:#222;">
        <h2 style="color:#003494;">Thank you for your quote request, ${yourName}!</h2>
        <p>We've received your request and our sales team will be in touch shortly.</p>
        <h3>Your Configuration</h3>
        <table style="border-collapse:collapse; width:100%;">
          <tr><td style="padding:8px 12px; font-weight:bold; background:#f1f5f9;">Company Name</td><td style="padding:8px 12px;">${companyName}</td></tr>
          <tr><td style="padding:8px 12px; font-weight:bold; background:#f1f5f9;">Part Number</td><td style="padding:8px 12px; font-family:monospace; font-size:16px; font-weight:bold;">${partNumber}</td></tr>
        </table>
        <p style="margin-top:24px; color:#666;">If you have any questions, please contact us at <a href="mailto:sales@helixlinear.com">sales@helixlinear.com</a>.</p>
      </div>
    `;

    await transporter.sendMail({
      from: fromAddress,
      to: yourEmail,
      subject: `Your Quote Request — ${partNumber}`,
      html: confirmBody,
    });

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}