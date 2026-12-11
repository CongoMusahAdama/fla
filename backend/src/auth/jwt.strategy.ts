
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, isValidObjectId } from 'mongoose';
import { resolveJwtSecret } from '../common/env-secrets.util';
import { User, UserDocument } from '../users/schemas/user.schema';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
    constructor(@InjectModel(User.name) private readonly userModel: Model<UserDocument>) {
        super({
            jwtFromRequest: ExtractJwt.fromExtractors([
                ExtractJwt.fromAuthHeaderAsBearerToken(),
                (req) => {
                    let token = null;
                    if (req && req.cookies) {
                        token = req.cookies['fla_token'];
                    }
                    return token;
                },
            ]),
            ignoreExpiration: false,
            secretOrKey: resolveJwtSecret(),
        });
    }

    /**
     * The signature alone is not enough: the account must still exist, must not be banned,
     * and the token's version must match (password change/reset and bans bump it).
     * Role comes from the database so a demoted user loses access immediately.
     */
    async validate(payload: any) {
        const userId = payload?.sub != null ? String(payload.sub) : '';
        if (!isValidObjectId(userId)) {
            throw new UnauthorizedException('Session invalid');
        }

        const user = await this.userModel
            .findById(userId)
            .select('role status tokenVersion')
            .lean()
            .exec();
        if (!user) {
            throw new UnauthorizedException('Session invalid');
        }
        if ((user as any).status === 'banned') {
            throw new UnauthorizedException('This account has been suspended');
        }
        // Tokens issued before tokenVersion existed carry no `tv`; treat missing as 0 on both sides.
        const tokenVersion = Number(payload?.tv ?? 0) || 0;
        const currentVersion = Number((user as any).tokenVersion ?? 0) || 0;
        if (tokenVersion !== currentVersion) {
            throw new UnauthorizedException('Session expired. Please sign in again.');
        }

        return { userId, username: payload.username, role: (user as any).role };
    }
}
