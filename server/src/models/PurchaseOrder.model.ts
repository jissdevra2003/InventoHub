import mongoose ,{ Document, Schema, Types } from 'mongoose'


export interface IPurchaseOrderItem {
  product_id: Types.ObjectId;
  product_name?:string
  sku:string
  quantity: number;
  received_quantity?: number;
  returned_quantity?: number;
  cost_price: number;

}

export type PurchaseOrderStatus = "draft" | "ordered" | "partially_received" | "received" | "cancelled";

export interface IPurchaseOrder extends Document {
  market_id: Types.ObjectId;
  purchase_number:string
  count:number
  shop_id: Types.ObjectId;
  supplier_id: Types.ObjectId;
    items: IPurchaseOrderItem[];
  subtotal: number;
  total_amount: number;
  notes?: string;
  status: PurchaseOrderStatus;
    created_by: Types.ObjectId;        // user_id
  createdAt?: Date;
  updatedAt?: Date;
}

const purchaseItemSchema=new Schema<IPurchaseOrderItem>(
{
product_id:{
type:Schema.Types.ObjectId,
ref: "Product", 
required: true

},
quantity: { type: Number,
   required: true,
    min: 1
   },
   received_quantity: {
    type: Number,
    default: 0,
    min: 0
   },
   returned_quantity: {
    type: Number,
    default: 0,
    min: 0
   },
   product_name:{
    type:String,

   },

   sku:{
    type:String,
    required:true
   },

   cost_price:{
    type:Number,
    required:true,
    min:0
   }

},
{ _id: true }

)


const purchaseOrderSchema=new Schema<IPurchaseOrder>(
  {
market_id:{
type:Schema.Types.ObjectId,
ref:"Market",
required:true

},
purchase_number:{       //PO-00001 (purchase number)
  type:String,
  required:true,
  index:true,
  trim:true

},

// internal counter for making PO-00001, PO-00002...
count: { type: Number, default: 0 },

  

shop_id:{
type:Schema.Types.ObjectId,
ref:"Shop"
},
supplier_id:{
  type:Schema.Types.ObjectId,
  ref:"Supplier",
  required:true
},
items: { type: [purchaseItemSchema],
   required: true,
    default: [] 
  },
  subtotal: { type: Number,
     required: true,
      default: 0 
    },

    total_amount: { type: Number,
       required: true,
        default: 0 
      },

      notes: {
        type: String,
        trim: true
      },

      status: { type: String,
         enum: ["draft", "ordered", "partially_received", "received", "cancelled"],
          default: "draft" 
        },

        created_by: { type: Schema.Types.ObjectId,
           ref: "User",
            required: true
           }


  },
  {timestamps:true}

);

purchaseOrderSchema.index({ market_id: 1, purchase_number: 1 }, { unique: true });

export const PurchaseOrder=mongoose.model<IPurchaseOrder>("PurchaseOrder",purchaseOrderSchema);