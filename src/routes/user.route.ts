import express from 'express';
import {
   getAllUsers,
   deleteUser,
   updateMyProfile,
   getUserbyId,
   getCurrentUser,
   uploadUserPhoto,
   reSizephoto,
} from '../controllers/User.controller';
import { authorization, restrictTo } from '../controllers/Auth.controller';
const userRoute = express.Router();

/**
 * @openapi
 * /user:
 *   get:
 *     tags:
 *       - Users
 *     summary: List active users (admin)
 *     description: >-
 *       Admin only. Return accounts whose active value is not false. This endpoint does not
 *       support pagination, filtering or sorting through query parameters.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: Account list.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Get all users successfully!
 *                 total:
 *                   type: integer
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/User'
 *       '401':
 *         $ref: '#/components/responses/Unauthorized'
 *       '403':
 *         $ref: '#/components/responses/Forbidden'
 */
userRoute.get('/', authorization, restrictTo('admin'), getAllUsers);
/**
 * @openapi
 * /user/me:
 *   get:
 *     tags:
 *       - Users
 *     summary: Get the signed-in account profile
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: Current account profile.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Get get user successfully!
 *                 data:
 *                   $ref: '#/components/schemas/User'
 *       '401':
 *         $ref: '#/components/responses/Unauthorized'
 *       '403':
 *         $ref: '#/components/responses/Forbidden'
 *       '404':
 *         $ref: '#/components/responses/NotFound'
 */
userRoute.get('/me', authorization, getCurrentUser, getUserbyId);
/**
 * @openapi
 * /user/{id}:
 *   get:
 *     tags:
 *       - Users
 *     summary: Get a user by ID (admin)
 *     description: Admin only. Inactive accounts can also be retrieved.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: The user MongoDB ObjectId.
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: User details.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Get get user successfully!
 *                 data:
 *                   $ref: '#/components/schemas/User'
 *       '400':
 *         $ref: '#/components/responses/BadRequest'
 *       '401':
 *         $ref: '#/components/responses/Unauthorized'
 *       '403':
 *         $ref: '#/components/responses/Forbidden'
 *       '404':
 *         $ref: '#/components/responses/NotFound'
 */
userRoute.get('/:id', authorization, restrictTo('admin'), getUserbyId);
/**
 * @openapi
 * /user/delete-me:
 *   delete:
 *     tags:
 *       - Users
 *     summary: Deactivate the signed-in account
 *     description: >-
 *       Soft-delete the account by setting active to false. Subsequent authenticated
 *       requests are rejected; an admin can reactivate the account through /active-account.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '204':
 *         description: Account deactivated; HTTP 204 has no response body.
 *       '401':
 *         $ref: '#/components/responses/Unauthorized'
 *       '403':
 *         $ref: '#/components/responses/Forbidden'
 *       '404':
 *         $ref: '#/components/responses/NotFound'
 */
userRoute.delete('/delete-me', authorization, deleteUser);
/**
 * @openapi
 * /user/update-profile:
 *   patch:
 *     tags:
 *       - Users
 *     summary: Update the name, email and profile photo
 *     description: >-
 *       Available to every signed-in account. Only name and email body fields are updated;
 *       upload the photo file using multipart/form-data. Images are converted to 500 by 500
 *       pixel JPEGs at quality 90. Do not send password or passWordConfirm to this endpoint.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateProfileInput'
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *               photo:
 *                 type: string
 *                 format: binary
 *                 description: One file whose MIME type starts with image.
 *     responses:
 *       '200':
 *         description: Profile after the update.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: success
 *                 user:
 *                   $ref: '#/components/schemas/User'
 *       '400':
 *         description: >-
 *           Invalid or duplicate email, password fields supplied, a non-image file or an
 *           invalid upload.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       '401':
 *         $ref: '#/components/responses/Unauthorized'
 *       '403':
 *         $ref: '#/components/responses/Forbidden'
 *       '500':
 *         description: Failed to process or save the image file.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
userRoute.patch('/update-profile', authorization, uploadUserPhoto, reSizephoto, updateMyProfile);

export default userRoute;
