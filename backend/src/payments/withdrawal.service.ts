import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Withdrawal, WithdrawalDocument } from './schemas/withdrawal.schema';
import { UsersService } from '../users/users.service';
import { SettingsService } from '../settings/settings.service';

@Injectable()
export class WithdrawalService {
    constructor(
        @InjectModel(Withdrawal.name) private withdrawalModel: Model<WithdrawalDocument>,
        private readonly usersService: UsersService,
        private readonly settingsService: SettingsService,
    ) { }

    async requestWithdrawal(vendorId: string, amount: number, paymentDetails: any) {
        if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
            throw new BadRequestException('Enter a valid withdrawal amount');
        }
        paymentDetails = paymentDetails || {};

        const vendor = await this.usersService.findOneById(vendorId);
        if (!vendor) throw new NotFoundException('Vendor not found');

        if (Number(vendor.walletBalance || 0) < amount) {
            throw new BadRequestException('Insufficient balance');
        }

        const minWithdrawal = (await this.settingsService.getSetting('withdrawal_minimum')) || 50;
        if (amount < minWithdrawal) {
            throw new BadRequestException(`Minimum withdrawal amount is GH₵ ${minWithdrawal}`);
        }

        // Commission Logic: Use dynamic commission setting (default 10%), but 0% for referees (already calculated in earning)
        const isReferee = vendor.role === 'referee';
        const commissionRate = isReferee ? 0 : (await this.settingsService.getSetting('platform_commission')) || 6;
        const adminCommission = amount * (commissionRate / 100);
        const netAmount = amount - adminCommission;

        const withdrawal = new this.withdrawalModel({
            vendorId: new Types.ObjectId(vendorId),
            amount,
            adminCommission,
            netAmount,
            status: 'pending',
            paymentMethod: paymentDetails.paymentMethod || 'momo',
            momoNumber: paymentDetails.momoNumber || vendor.momoNumber,
            accountName: paymentDetails.accountName || vendor.accountName,
            notes: paymentDetails.notes,
        });

        // Deduct atomically: the balance check and the debit are one Mongo operation,
        // so two parallel requests cannot both spend the same money.
        const debited = await this.usersService.debitWalletBalance(vendorId, amount);
        if (!debited) {
            throw new BadRequestException('Insufficient balance');
        }

        try {
            return await withdrawal.save();
        } catch (err) {
            // Saving the request failed: give the money back.
            await this.usersService.creditWalletBalance(vendorId, amount);
            throw err;
        }
    }

    async approveWithdrawal(withdrawalId: string, adminNotes?: string) {
        // Atomic pending -> processed, so approve and decline cannot both win.
        const withdrawal = await this.withdrawalModel.findOneAndUpdate(
            { _id: withdrawalId, status: 'pending' },
            { $set: { status: 'processed', adminNotes, processedAt: new Date() } },
            { new: true },
        );
        if (!withdrawal) {
            const exists = await this.withdrawalModel.exists({ _id: withdrawalId });
            if (!exists) throw new NotFoundException('Withdrawal request not found');
            throw new BadRequestException('Withdrawal is not pending');
        }
        return withdrawal;
    }

    async declineWithdrawal(withdrawalId: string, adminNotes?: string) {
        // Claim the pending request atomically so a double-click cannot refund twice.
        const withdrawal = await this.withdrawalModel.findOneAndUpdate(
            { _id: withdrawalId, status: 'pending' },
            { $set: { status: 'declined', adminNotes, declinedAt: new Date() } },
            { new: true },
        );
        if (!withdrawal) {
            const exists = await this.withdrawalModel.exists({ _id: withdrawalId });
            if (!exists) throw new NotFoundException('Withdrawal request not found');
            throw new BadRequestException('Withdrawal is not pending');
        }

        // Refund the amount back to vendor's wallet ($inc — no read-then-write race)
        if (Number(withdrawal.amount) > 0) {
            await this.usersService.creditWalletBalance(withdrawal.vendorId.toString(), Number(withdrawal.amount));
        }

        return withdrawal;
    }

    async getVendorWithdrawals(vendorId: string) {
        return this.withdrawalModel.find({ vendorId: new Types.ObjectId(vendorId) }).sort({ createdAt: -1 }).exec();
    }

    async getAllWithdrawals() {
        return this.withdrawalModel.find().populate('vendorId', 'name email shopName').sort({ createdAt: -1 }).exec();
    }
}
