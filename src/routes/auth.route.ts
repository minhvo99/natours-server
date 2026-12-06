import express from 'express';
import AuthController from '../controllers/Auth.controller';

export default class AuthRoute {
   readonly router = express.Router();

   constructor(controller: AuthController) {
      /**
       * @openapi
       * /sign-up:
       *   post:
       *     tags:
       *       - Auth
       *     summary: Register an account
       *     description: >-
       *       Create a guest account, send a welcome email and return two JWTs. Sign-up does not
       *       accept role or photo.
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/SignUpInput'
       *     responses:
       *       '201':
       *         description: Account created successfully.
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/AuthTokens'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '500':
       *         description: >-
       *           Server or email delivery error; the account may already have been created before
       *           email delivery failed.
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/Error'
       */
      this.router.post('/sign-up', controller.signUp);
      /**
       * @openapi
       * /log-in:
       *   post:
       *     tags:
       *       - Auth
       *     summary: Log in with email and password
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/LoginInput'
       *     responses:
       *       '200':
       *         description: Logged in successfully.
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/AuthTokens'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '404':
       *         description: The account is inactive (after the password has been verified).
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/Error'
       */
      this.router.post('/log-in', controller.logIn);
      /**
       * @openapi
       * /forgot-password:
       *   post:
       *     tags:
       *       - Auth
       *     summary: Send a password reset email
       *     description: >-
       *       The reset token is valid for 10 minutes. Take the token from the email link and send
       *       PATCH /reset-password/{token}; the JSON response does not include the token.
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/EmailInput'
       *     responses:
       *       '200':
       *         description: Email sent.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 status:
       *                   type: string
       *                   example: success
       *                 message:
       *                   type: string
       *                   example: Token sent to mail!
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       *       '500':
       *         description: Failed to send the password reset email.
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/Error'
       */
      this.router.post('/forgot-password', controller.forgotPassWord);
      /**
       * @openapi
       * /google-login:
       *   post:
       *     tags:
       *       - Auth
       *     summary: Log in with a Google ID token
       *     description: >-
       *       Verify the Google ID token and create a guest account if no account has the
       *       corresponding email.
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/GoogleLoginInput'
       *     responses:
       *       '200':
       *         description: Google authentication succeeded.
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/AuthTokens'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       */
      this.router.post('/google-login', controller.loginWithGoogle);
      /**
       * @openapi
       * /reset-password/{token}:
       *   patch:
       *     tags:
       *       - Auth
       *     summary: Reset the password using the emailed token
       *     description: >-
       *       No Bearer token is required. Use the raw token from the email rather than the
       *       database hash. After the password changes, the reset token is removed and older JWTs
       *       are rejected when their issue time predates the password change.
       *     parameters:
       *       - name: token
       *         in: path
       *         required: true
       *         description: The 64-character hexadecimal token from the email; expires after 10 minutes.
       *         schema:
       *           type: string
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/ResetPasswordInput'
       *     responses:
       *       '200':
       *         description: Password changed and new JWTs issued.
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/AuthTokens'
       *       '400':
       *         description: The token is invalid or has expired.
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/Error'
       */
      this.router.patch('/reset-password/:token', controller.resetPassWord);
      /**
       * @openapi
       * /change-password:
       *   patch:
       *     tags:
       *       - Auth
       *     summary: Change the signed-in account password
       *     security:
       *       - bearerAuth: []
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/ChangePasswordInput'
       *     responses:
       *       '200':
       *         description: Password changed successfully and new JWTs issued.
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/AuthTokens'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         description: The JWT is invalid or the current password is incorrect.
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/Error'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       */
      this.router.patch('/change-password', controller.authorization, controller.updatePassword);
      /**
       * @openapi
       * /active-account:
       *   patch:
       *     tags:
       *       - Auth
       *     summary: Reactivate an account by email (admin)
       *     description: >-
       *       Admin only. Set active to true; data contains the document before the update because
       *       the controller does not enable new: true. The active field is excluded by default.
       *     security:
       *       - bearerAuth: []
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/EmailInput'
       *     responses:
       *       '200':
       *         description: Account activated.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                   example: User with email minh@example.com activated successfully!
       *                 data:
       *                   $ref: '#/components/schemas/User'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       */
      this.router.patch(
         '/active-account',
         controller.authorization,
         controller.restrictTo('admin'),
         controller.activeAccount,
      );
   }
}
