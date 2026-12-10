import nodemailer from 'nodemailer';
import { config } from '../config.js';

export const canSendMail = Boolean(config.smtpUrl);
const transport = canSendMail ? nodemailer.createTransport(config.smtpUrl) : null;

export const sendCode = (to, code) =>
  transport.sendMail({
    from: config.mailFrom,
    to,
    subject: `${code} is your Kadam code`,
    text: `Your Kadam code is ${code}. It works for 10 minutes.\n\nIf you did not ask for it, ignore this email. Nobody can get in without the code.`,
  });
