import type {
  DriverUpdateKind, ErrorCode, FailureOwner, FailureReason, HoldReason, Issue, LedgerRow, MoneyEntry,
  MoneyStatus, ParcelEventType, ParcelSize, ParcelStatus, PaymentMethod, PaymentType, Role, ShopLabel,
  Holder, NextStep, RunView, Text2, UserStatus, VehicleKind,
} from "@/domain";
import { maxWeightGrams } from "@/domain/box";

export const holderText: Record<Holder["kind"], Text2> = {
  shop: { en: "At the shop", ar: "في المتجر" },
  driver: { en: "With the driver", ar: "مع السائق" },
  carrier: { en: "With the carrier", ar: "مع شركة النقل" },
  buyer: { en: "With the buyer", ar: "مع المستلم" },
};

export const nextStepText: Record<NextStep, Text2> = {
  assign_pickup: { en: "Assign a pickup driver", ar: "تعيين سائق للاستلام" },
  pick_up: { en: "Pick up from the shop", ar: "الاستلام من المتجر" },
  start_delivery: { en: "Start delivery", ar: "بدء التوصيل" },
  deliver: { en: "Deliver to the buyer", ar: "التسليم للمستلم" },
  decide: { en: "Review with dispatch", ar: "المراجعة مع منسّق التوصيل" },
  hand_back: { en: "Hand back to the shop", ar: "إعادة الطرد إلى المتجر" },
  none: { en: "No more steps", ar: "لا خطوات أخرى" },
};

export const runTiming: Record<RunView["timing"], Text2> = {
  on_time: { en: "On the way", ar: "في الطريق" },
  late: { en: "Late", ar: "متأخر" },
  finished: { en: "Finished", ar: "انتهت الجولة" },
  not_started: { en: "Not started", ar: "لم تبدأ الجولة" },
};

export const parcelStatus: Record<ParcelStatus, Text2> = {
  submitted: { en: "Finding a driver", ar: "جارٍ البحث عن سائق" },
  confirmed: { en: "Pickup confirmed", ar: "تم تأكيد الاستلام" },
  picked_up: { en: "Picked up", ar: "تم الاستلام" },
  out_for_delivery: { en: "On the way", ar: "في الطريق" },
  attempt_failed: { en: "Delivery failed", ar: "تعذّر التسليم" },
  delivered: { en: "Delivered", ar: "تم التسليم" },
  returning: { en: "Returning to shop", ar: "في طريق العودة للمتجر" },
  returned: { en: "Returned to shop", ar: "أُعيد للمتجر" },
  cancelled: { en: "Cancelled", ar: "ملغى" },
};

export const moneyStatus: Record<MoneyStatus, Text2> = {
  to_collect: { en: "To collect", ar: "بانتظار التحصيل" },
  part_paid: { en: "Part paid", ar: "دفع المستلم جزءًا من المبلغ" },
  collected: { en: "Collected", ar: "تم التحصيل" },
  short: { en: "Shortage", ar: "نقص في المبلغ" },
  reconciled: { en: "Reconciled", ar: "تمت المطابقة" },
  in_payout: { en: "In payout batch", ar: "ضمن دفعة للمتجر" },
  paid: { en: "Paid", ar: "تم الدفع للمتجر" },
  refunded: { en: "Refunded", ar: "أُعيد المبلغ للمستلم" },
  closed: { en: "Closed", ar: "مغلق" },
};

export const entryStage: Record<MoneyEntry["stage"], Text2> = {
  held: { en: "With driver or carrier", ar: "مع السائق أو شركة النقل" },
  handed_over: { en: "Awaiting matching", ar: "بانتظار المطابقة" },
  short: moneyStatus.short,
  reconciled: moneyStatus.reconciled,
  in_payout: moneyStatus.in_payout,
  settled: { en: "Settled", ar: "تمت التسوية" },
};

export const ledgerKind: Record<LedgerRow["kind"], Text2> = {
  payment: { en: "Buyer payment", ar: "دفعة من المستلم" },
  refund: { en: "Refund", ar: "مبلغ مُعاد للمستلم" },
  fee: { en: "AbuLogi fee", ar: "عمولة أبو لوجي" },
  driver_payment: { en: "Fee paid", ar: "أجرة مدفوعة" },
  driver_fee: { en: "Delivery and return fees", ar: "أجور التوصيل والإرجاع" },
  waived: { en: "Balance waived", ar: "إعفاء من المبلغ المتبقي" },
  handover: { en: "Handover", ar: "تسليم المبلغ للشركة" },
  payout: { en: "Shop payout", ar: "تحويل مستحقات المتجر" },
};

export const shopLabelText: Record<ShopLabel, Text2> = {
  submitted: parcelStatus.submitted,
  confirmed: parcelStatus.confirmed,
  picked_up: parcelStatus.picked_up,
  out_for_delivery: parcelStatus.out_for_delivery,
  problem: { en: "Delivery problem", ar: "مشكلة في التوصيل" },
  on_hold: { en: "On hold", ar: "معلّق" },
  delivered_part_paid: { en: "Delivered · part paid", ar: "تم التسليم · دُفع جزء من المبلغ" },
  delivered_payout_pending: { en: "Delivered · payout pending", ar: "تم التسليم · بانتظار تحويل المستحقات" },
  paid: moneyStatus.paid,
  refunded: moneyStatus.refunded,
  returning: parcelStatus.returning,
  returned: parcelStatus.returned,
  cancelled: parcelStatus.cancelled,
};

export const role: Record<Role, Text2> = {
  owner: { en: "Owner", ar: "صاحب الشركة" },
  admin: { en: "Admin", ar: "مدير النظام" },
  dispatcher: { en: "Dispatcher", ar: "منسّق التوصيل" },
  finance: { en: "Finance", ar: "المحاسبة" },
  payout_approver: { en: "Payout approver", ar: "مسؤول اعتماد الدفعات" },
  merchant: { en: "Merchant", ar: "تاجر" },
  driver: { en: "Driver", ar: "سائق" },
};

export const userStatus: Record<UserStatus, Text2> = {
  invited: { en: "Invited", ar: "بانتظار قبول الدعوة" },
  active: { en: "Active", ar: "نشط" },
  suspended: { en: "Suspended", ar: "موقوف" },
  pending: { en: "Waiting for approval", ar: "بانتظار الموافقة" },
  declined: { en: "Declined", ar: "مرفوض" },
};

export const failureReason: Record<FailureReason, Text2> = {
  no_answer: { en: "No answer", ar: "لا يوجد رد" },
  wrong_address: { en: "Wrong address", ar: "العنوان غير صحيح" },
  buyer_not_home: { en: "Buyer not home", ar: "المستلم غير موجود" },
  buyer_refused: { en: "Buyer refused", ar: "رفض المستلم الطرد" },
  no_money: { en: "Unable to pay", ar: "المبلغ غير متوفر مع المستلم" },
  damaged: { en: "Damaged parcel", ar: "الطرد تالف" },
  road_closed: { en: "Road closed", ar: "الطريق مغلق" },
  other: { en: "Other", ar: "سبب آخر" },
};

export const failureOwner: Record<FailureOwner, Text2> = {
  dispatch: { en: "Dispatch", ar: "قسم التوصيل" },
  shop: { en: "Shop", ar: "المتجر" },
  buyer: { en: "Buyer", ar: "المستلم" },
};

export const holdReason: Record<HoldReason, Text2> = {
  area_paused: { en: "Area paused", ar: "التوصيل متوقف مؤقتًا في المنطقة" },
  road_closed: failureReason.road_closed,
  buyer_refused: failureReason.buyer_refused,
  other: failureReason.other,
};

export const parcelSize: Record<ParcelSize, Text2> = {
  small: { en: "Small", ar: "صغير" },
  medium: { en: "Medium", ar: "متوسط" },
  large: { en: "Large", ar: "كبير" },
};

/** The box's longest side, so a shop can tell which size to pick. */
export const parcelSizeLimit: Record<ParcelSize, Text2> = {
  small: { en: "up to 35 cm", ar: "حتى 35 سم" },
  medium: { en: "up to 60 cm", ar: "حتى 60 سم" },
  large: { en: "over 60 cm", ar: "أكثر من 60 سم" },
};

export const kilogram: Text2 = { en: "kg", ar: "كغم" };

export const vehicleKind: Record<VehicleKind, Text2> = {
  foot: { en: "On foot", ar: "مشيًا" },
  bicycle: { en: "Bicycle", ar: "دراجة هوائية" },
  motorbike: { en: "Motorbike", ar: "دراجة نارية" },
  car: { en: "Car", ar: "سيارة" },
  taxi: { en: "Taxi", ar: "تاكسي" },
  van: { en: "Van", ar: "فان" },
};

export const carryWords = {
  vehicle: { en: "Vehicle", ar: "وسيلة النقل" },
  fragile: { en: "Fragile", ar: "قابل للكسر" },
} satisfies Record<string, Text2>;

export const paymentType: Record<PaymentType, Text2> = {
  prepaid: { en: "Prepaid", ar: "مدفوع مسبقًا" },
  on_delivery: { en: "Pay on delivery", ar: "الدفع عند الاستلام" },
};

export const paymentMethod: Record<PaymentMethod, Text2> = {
  cash: { en: "Cash", ar: "نقدًا" },
  electronic: { en: "Electronic payment", ar: "دفع إلكتروني" },
};

export const driverUpdateKind: Record<DriverUpdateKind, Text2> = {
  on_my_way: { en: "On my way", ar: "أنا في الطريق" },
  on_time: { en: "On time", ar: "سأصل في الموعد" },
  running_late: { en: "Running late", ar: "سأتأخر" },
  arriving_soon: { en: "Arriving soon", ar: "سأصل قريبًا" },
  checkpoint: { en: "Waiting at a checkpoint", ar: "أنتظر عند حاجز" },
  road_closed: failureReason.road_closed,
};

export const parcelEventType: Record<ParcelEventType, Text2> = {
  submitted: parcelStatus.submitted,
  pickup_cancelled: { en: "Pickup cancelled", ar: "أُلغي الاستلام" },
  edited: { en: "Order edited", ar: "تم تعديل الطلب" },
  cancelled: { en: "Order cancelled", ar: "تم إلغاء الطلب" },
  pickup_changed: { en: "Pickup location changed", ar: "غيّر المتجر موقع الاستلام" },
  confirmed: parcelStatus.confirmed,
  window_changed: { en: "Delivery window changed", ar: "تغيّر موعد التوصيل" },
  assigned: { en: "Assigned for delivery", ar: "تم تحديد من سيوصّل الطرد" },
  unassigned: { en: "Driver removed", ar: "أُلغي تعيين السائق" },
  picked_up: parcelStatus.picked_up,
  out_for_delivery: parcelStatus.out_for_delivery,
  driver_update: { en: "Driver update", ar: "تحديث من السائق" },
  photo_added: { en: "Photo added", ar: "أُضيفت صورة" },
  delivered: parcelStatus.delivered,
  attempt_failed: parcelStatus.attempt_failed,
  retry_scheduled: { en: "Retry scheduled", ar: "تحدّد موعد جديد للتوصيل" },
  return_requested: { en: "Return requested", ar: "طلب المتجر إعادة الطرد" },
  return_started: parcelStatus.returning,
  returned: parcelStatus.returned,
  hold_placed: { en: "Delivery put on hold", ar: "تم تعليق التوصيل" },
  hold_lifted: { en: "Hold lifted", ar: "تم رفع التعليق" },
  buyer_confirmed: { en: "Buyer confirmed", ar: "أكّد المستلم الموعد" },
  buyer_directions: { en: "Buyer updated directions", ar: "وضّح المستلم العنوان" },
  buyer_reschedule: { en: "Buyer requested a new day", ar: "طلب المستلم يومًا آخر للتوصيل" },
  buyer_refused: failureReason.buyer_refused,
  contacted: { en: "Contact logged", ar: "تم تسجيل التواصل" },
  issue_opened: { en: "Issue opened", ar: "تم فتح بلاغ" },
  issue_resolved: { en: "Issue resolved", ar: "تم حلّ البلاغ" },
  payment_collected: moneyStatus.collected,
  part_payment: { en: "Part payment received", ar: "تم تحصيل جزء من المبلغ" },
  balance_paid: { en: "Balance paid", ar: "تم تحصيل باقي المبلغ" },
  balance_waived: { en: "Balance waived", ar: "أُعفي المستلم من دفع الباقي" },
  refunded: moneyStatus.refunded,
  handed_over: { en: "Money handed over", ar: "تم تسليم المبلغ للشركة" },
  shortage_flagged: { en: "Shortage reported", ar: "تم تسجيل نقص في المبلغ" },
  shortage_resolved: { en: "Shortage resolved", ar: "تمت تسوية النقص" },
  reconciled: moneyStatus.reconciled,
  added_to_payout: { en: "Added to payout", ar: "أُضيف الطرد لدفعة المتجر" },
  removed_from_payout: { en: "Removed from payout", ar: "أُزيل الطرد من دفعة المتجر" },
  paid_out: { en: "Shop paid", ar: "تم تحويل المستحقات للمتجر" },
};

export const issueTopic: Record<Issue["topic"], Text2> = {
  where_is_it: { en: "Where is my parcel?", ar: "أين طردي؟" },
  change_details: { en: "Change order details", ar: "تعديل بيانات الطلب" },
  damaged: failureReason.damaged,
  lost: { en: "Lost parcel", ar: "الطرد مفقود" },
  wrong_amount: { en: "Wrong amount", ar: "المبلغ غير صحيح" },
  other: { en: "Other", ar: "موضوع آخر" },
};

export const errorText: Record<ErrorCode, Text2> = {
  not_allowed: {
    en: "You don’t have access. Ask an admin for help.",
    ar: "ليست لديك صلاحية. تواصل مع مدير النظام.",
  },
  not_found: {
    en: "We couldn’t find that. Check the number or link and try again.",
    ar: "لم نجد المطلوب. تأكد من الرقم أو الرابط وحاول مرة أخرى.",
  },
  wrong_status: {
    en: "This action is unavailable. Check the current status and try again.",
    ar: "هذا الإجراء غير متاح الآن. راجع الحالة الحالية وحاول مرة أخرى.",
  },
  assignment_changed: {
    en: "Pickup assignment changed. Nothing was cancelled.",
    ar: "تغيّر السائق المكلّف بالاستلام. لم نُلغِ الاستلام.",
  },
  on_hold: {
    en: "Delivery is on hold. Ask dispatch to lift the hold first.",
    ar: "التوصيل معلّق. اطلب من قسم التوصيل رفع التعليق أولًا.",
  },
  missing_field: {
    en: "Fill in the missing details and try again.",
    ar: "أكمل البيانات الناقصة وحاول مرة أخرى.",
  },
  bad_email: { en: "Enter a valid email address.", ar: "أدخل بريدًا إلكترونيًا صحيحًا." },
  contact_taken: { en: "Another account uses this contact.", ar: "بيانات الاتصال مستخدمة في حساب آخر." },
  customer_saved: { en: "Already in your customers.", ar: "موجود ضمن عملائك." },
  bad_phone: {
    en: "Enter a valid mobile number.",
    ar: "أدخل رقم جوال صحيحًا.",
  },
  bad_amount: {
    en: "Check the amount in shekels. Use up to two decimal places.",
    ar: "راجع المبلغ بالشيكل. استخدم منزلتين عشريتين على الأكثر.",
  },
  amount_over_limit: {
    en: "The amount exceeds the limit. Check the amount or ask support.",
    ar: "المبلغ أعلى من الحد المسموح. راجع المبلغ أو تواصل مع الدعم.",
  },
  bad_weight: { en: "Enter the weight in kilograms, such as 1.5.", ar: "أدخل الوزن بالكيلوغرام، مثل 1.5." },
  weight_over_limit: {
    en: `We carry boxes up to ${maxWeightGrams / 1000} kg.`,
    ar: `ننقل الطرود حتى ${maxWeightGrams / 1000} كغم.`,
  },
  amount_mismatch: {
    en: "Enter the total including delivery.",
    ar: "أدخل المجموع مع أجرة التوصيل.",
  },
  fee_changed: {
    en: "The delivery fee changed. Reopen the parcel to review it.",
    ar: "تغيّرت أجرة التوصيل. افتح الطرد من جديد لمراجعتها.",
  },
  part_payment_off: {
    en: "Part payment is off. Collect the full amount or report a failed delivery.",
    ar: "الدفع الجزئي غير متاح. حصّل كامل المبلغ أو سجّل تعذّر التسليم.",
  },
  part_reason_required: {
    en: "Explain why the buyer paid only part of the amount.",
    ar: "اكتب سبب دفع جزء من المبلغ فقط.",
  },
  nothing_owed: {
    en: "There’s no balance due. Check the payments already recorded.",
    ar: "لا يوجد مبلغ متبقٍ. راجع الدفعات المسجّلة.",
  },
  refund_too_large: {
    en: "Reduce the refund to the amount paid less any previous refunds.",
    ar: "خفّض المبلغ إلى ما دفعه المستلم بعد خصم ما أُعيد له سابقًا.",
  },
  duplicate_invoice: {
    en: "This invoice is already in use. Check your shipments before submitting again.",
    ar: "رقم الفاتورة مستخدم. راجع شحناتك قبل إرسال الطلب مرة أخرى.",
  },
  duplicate_receipt: {
    en: "This receipt is already recorded. Check the receipt number.",
    ar: "هذا الإيصال مسجّل من قبل. تأكد من رقم الإيصال.",
  },
  duplicate_reference: {
    en: "This transfer is already recorded. Check the bank reference.",
    ar: "هذا التحويل مسجّل من قبل. راجع رقم مرجع التحويل البنكي.",
  },
  area_unavailable: {
    en: "Delivery is unavailable in this area. Check the location or contact dispatch.",
    ar: "التوصيل غير متاح في هذه المنطقة. تأكد من الموقع أو تواصل مع قسم التوصيل.",
  },
  driver_full: {
    en: "This driver has no room for more stops. Choose another driver.",
    ar: "وصل السائق للحد الأقصى من المحطات. اختر سائقًا آخر.",
  },
  vehicle_not_allowed: {
    en: "This driver’s vehicle can’t take this parcel. Choose another driver.",
    ar: "وسيلة نقل هذا السائق لا تناسب الطرد. اختر سائقًا آخر.",
  },
  bad_pickup_time: {
    en: "Choose a pickup time within the next 14 days.",
    ar: "اختر موعد استلام من الآن وحتى 14 يومًا.",
  },
  retry_used: {
    en: "You’ve used the one retry. Arrange a return to the shop.",
    ar: "تمت إعادة المحاولة من قبل. رتّب إعادة الطرد للمتجر.",
  },
  buyer_not_agreed: {
    en: "Confirm the new time with the buyer before scheduling a retry.",
    ar: "اتفق مع المستلم على الموعد الجديد قبل تسجيل محاولة أخرى.",
  },
  signature_required: {
    en: "Enter the recipient’s name and get their signature.",
    ar: "أدخل اسم المستلم واطلب توقيعه.",
  },
  receipt_required: {
    en: "Record the payment and receipt number to complete delivery.",
    ar: "سجّل الدفعة ورقم الإيصال لإتمام التسليم.",
  },
  nothing_to_hand_over: {
    en: "There’s no money to hand over. Check your recorded payments.",
    ar: "لا توجد مبالغ للتسليم. راجع الدفعات المسجّلة.",
  },
  own_payout: {
    en: "You prepared this payout. Ask another approver to review it.",
    ar: "أنت أعددت هذه الدفعة. اطلب مراجعتها من شخص آخر مخوّل بالاعتماد.",
  },
  own_access: {
    en: "You can’t change your own access. Ask another admin.",
    ar: "لا يمكنك تعديل صلاحياتك بنفسك. اطلب ذلك من مدير آخر.",
  },
  payout_not_positive: {
    en: "The payout must be above zero after fees. Check the parcels in this batch.",
    ar: "يجب أن يبقى مبلغ للدفع بعد خصم الرسوم. راجع طرود الدفعة.",
  },
  no_bank_details: { en: "The shop hasn’t added its bank details yet.", ar: "لم يُضف المتجر بياناته البنكية بعد." },
  invite_expired: {
    en: "This invitation has expired. Ask an admin for a new one.",
    ar: "انتهت صلاحية الدعوة. اطلب دعوة جديدة من مدير النظام.",
  },
  last_owner: {
    en: "Add another active owner before changing this account.",
    ar: "أضف مالكًا آخر بحساب نشط قبل تعديل هذا الحساب.",
  },
};
