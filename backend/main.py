# import os
# import io
# import pickle
# import numpy as np
# import tensorflow as tf
# import bcrypt 
# from PIL import Image
# from fastapi import FastAPI, UploadFile, File, Form
# from supabase import create_client, Client
# from fastapi.middleware.cors import CORSMiddleware
# from dotenv import load_dotenv


# # 1. --- KONFIGURASI SUPABASE ---
# # MASUKKAN DATA DARI DASHBOARD SUPABASE KAMU DI SINI
# load_dotenv()

# SUPABASE_URL = os.getenv("SUPABASE_URL")
# SUPABASE_KEY = os.getenv("SUPABASE_KEY")

# supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

# app = FastAPI()
# app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

# # 2. --- LOAD AI (EFFICIENTNET) ---
# MODEL_PATH = "model_tailor.keras" # Pastikan nama file sesuai!
# model = tf.keras.models.load_model(MODEL_PATH)
# model.build(input_shape=(None, 224, 224, 3))

# with open("label_encoder.pkl", "rb") as f:
#     le = pickle.load(f)

# # Ambil layer Vektor (GAP Layer)
# try:
#     vector_model = tf.keras.Model(inputs=model.inputs, outputs=model.get_layer("vector_layer").output)
# except:
#     vector_model = tf.keras.Model(inputs=model.inputs, outputs=model.layers[1].output)

# # Fungsi Preprocessing
# def process_img(image_bytes):
#     img = Image.open(io.BytesIO(image_bytes)).convert("RGB").resize((224, 224))
#     img_array = np.array(img) / 255.0
#     return np.expand_dims(img_array, axis=0)

# # 3. --- ENDPOINT UNTUK TAILOR (UPLOAD PRODUK) ---
# # @app.post("/tailor/upload")
# # async def upload_product(name: str = Form(...), id_user: str = Form(...), file: UploadFile = File(...)):
# #     contents = await file.read()
    
# #     # AI Beraksi: Ambil Kategori & Vektor
# #     input_data = process_img(contents)
# #     preds = model.predict(input_data)
# #     category = le.classes_[np.argmax(preds[0])]
# #     vector = vector_model.predict(input_data)[0].tolist()

# #     # Simpan File Fisik ke Supabase Storage (Bucket: product-images)
# #     filename = f"{id_user}_{os.urandom(4).hex()}.jpg"
# #     supabase.storage.from_("product-images").upload(filename, contents)
# #     img_url = supabase.storage.from_("product-images").get_public_url(filename)

# #     # Simpan Data ke Tabel 'products'
# #     data = {
# #         "name": name,
# #         "id_user": id_user,
# #         "kategori": category,
# #         "image_url": img_url,
# #         "embedding": vector
# #     }
# #     supabase.table("products").insert(data).execute()

# #     return {"message": "Sukses!", "kategori_terdeteksi": category, "url": img_url}




# @app.post("/tailor/upload")
# async def upload_product(name: str = Form(...), id_user: str = Form(...), file: UploadFile = File(...)):
#     try:
#         print("1. Menerima file dari HP...")
#         contents = await file.read()
#         print(f"   -> Nama Produk: {name}, ID User: {id_user}, Ukuran File: {len(contents)} bytes")
        
#         # A. AI Beraksi: Ambil Kategori & Vektor
#         print("2. Menjalankan model AI (EfficientNet)...")
#         input_data = process_img(contents)
#         preds = model.predict(input_data)
#         category = le.classes_[np.argmax(preds[0])]
#         vector = vector_model.predict(input_data)[0].tolist()
#         print(f"   -> Kategori Terdeteksi: {category}, Panjang Vektor: {len(vector)}")

#         # B. Simpan File Fisik ke Supabase Storage
#         filename = f"{id_user}_{os.urandom(4).hex()}.jpg"
#         print(f"3. Mengunggah foto ke Supabase Storage dengan nama: {filename}...")
        
#         storage_response = supabase.storage.from_("product-images").upload(filename, contents)
#         print(f"   -> Respon Storage: {storage_response}")
        
#         img_url = supabase.storage.from_("product-images").get_public_url(filename)
#         print(f"   -> URL Foto: {img_url}")

#         # C. Simpan Data ke Tabel 'products'
#         print("4. Menyimpan data teks & vektor ke tabel 'products'...")
#         data = {
#             "name": name,
#             "id_user": id_user,
#             "kategori": category,
#             "image_url": img_url,
#             "embedding": vector
#         }
#         db_response = supabase.table("products").insert(data).execute()
#         print(f"   -> Respon Database: {db_response}")

#         print("5. UPLOAD SELESAI DENGAN SUKSES!")
#         return {"status": "success", "message": "Sukses!", "kategori_terdeteksi": category, "url": img_url}

#     except Exception as e:
#         print(f"❌ TERJADI ERROR DI BAGIAN BACKEND: {str(e)}")
#         return {"status": "error", "message": str(e)}


# # 4. --- ENDPOINT UNTUK CUSTOMER (CARI REKOMENDASI) ---
# @app.post("/customer/recommend")
# async def get_recommendation(file: UploadFile = File(...)):
#     contents = await file.read()
#     input_data = process_img(contents)

#     # AI Beraksi: Ambil Kategori & Vektor dari foto Kayla
#     preds = model.predict(input_data)
#     category = le.classes_[np.argmax(preds[0])]
#     vector = vector_model.predict(input_data)[0].tolist()

#     # MANGGIL FUNGSI SQL (RPC) DI SUPABASE
#     # Ini adalah bagian 'Matching' yang kita bahas
#     rpc_response = supabase.rpc("match_products", {
#         "query_embedding": vector,
#         "match_threshold": 0.5, # Minimal mirip 50%
#         "match_count": 5,        # Ambil 5 teratas
#         "filter_category": category # Filter kategori (Ide Dian!)
#     }).execute()

#     return {
#         "search_category": category,
#         "results": rpc_response.data
#     }
    
   
   
   
# @app.post("/register")
# async def register(
#     role: str = Form(...),
#     name: str = Form(...),
#     email: str = Form(...),
#     password: str = Form(...)
# ):
#     try:
#         clean_email = email.lower().strip()

#         # 1. Cek apakah email sudah pernah terdaftar sebelumnya
#         check_user = supabase.from_("profiles") \
#             .select("*") \
#             .eq("email", clean_email) \
#             .execute()
        
#         if check_user.data and len(check_user.data) > 0:
#             return {"status": "error", "message": "Email sudah terdaftar. Silakan gunakan email lain."}

#         # 2. Hashing Password menggunakan Bcrypt (Keamanan Skripsi)
#         salt = bcrypt.gensalt()
#         hashed_password = bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')

#         # 3. Masukkan data ke tabel 'profiles' di Supabase
#         new_user_data = {
#             "name": name,
#             "email": clean_email,
#             "password": hashed_password,
#             "role": role.lower().strip() # pastikan 'customer' atau 'tailor'
#         }

#         response = supabase.table("profiles").insert(new_user_data).execute()

#         return {
#             "status": "success", 
#             "message": "Akun berhasil didaftarkan!",
#             "user": response.data
#         }

#     except Exception as e:
#         return {"status": "error", "message": "Terjadi kesalahan server: " + str(e)}   
   
   
   



# @app.post("/login")
# async def login(identifier: str = Form(...), password: str = Form(...)):
#     try:
#         # 1. Cari user berdasarkan Email ATAU Nomor Telepon
#         response = supabase.from_("profiles") \
#             .select("*") \
#             .or_(f"email.eq.{identifier.lower().strip()},phone_number.eq.{identifier.strip()}") \
#             .execute()

#         users = response.data
#         if not users or len(users) == 0:
#             return {"status": "error", "message": "User tidak ditemukan"}

#         user = users[0]
#         db_password_hash = user.get('password')

#         # Cek jika user belum punya password di database
#         if not db_password_hash:
#             return {"status": "error", "message": "Password belum diatur di database"}

#         # 2. PROSES PENGECEKAN BCRYPT
#         # Mengubah password input (string) dan hash dari DB (string) menjadi bytes, lalu dicocokkan
#         user_bytes = password.encode('utf-8')
#         hash_bytes = db_password_hash.encode('utf-8')

#         if bcrypt.checkpw(user_bytes, hash_bytes):
#             return {"status": "success", "user": user}
#         else:
#             return {"status": "error", "message": "Password salah"}

#     except Exception as e:
#         print(f"Error Login: {str(e)}")
#         return {"status": "error", "message": "Terjadi kesalahan pada server"}
    
    
    
    
# if __name__ == "__main__":
#     import uvicorn
#     uvicorn.run(app, host="0.0.0.0", port=8000)



from PIL import Image, ImageOps
from fastapi import FastAPI, UploadFile, File, Form


import os
import io
import pickle
import numpy as np
import tensorflow as tf
import bcrypt
from PIL import Image, ImageOps
from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from supabase import create_client, Client
from dotenv import load_dotenv


# 1. --- KONFIGURASI SUPABASE ---
load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise RuntimeError(
        "SUPABASE_URL atau SUPABASE_KEY belum diatur di file .env."
    )

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

app = FastAPI(title="TailorApp Backend API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# 2. --- LOAD AI (EFFICIENTNET) ---
MODEL_PATH = "model_tailor.keras"  # Pastikan nama file sesuai
model = tf.keras.models.load_model(MODEL_PATH)
model.build(input_shape=(None, 224, 224, 3))

with open("label_encoder.pkl", "rb") as f:
    le = pickle.load(f)

# Ambil layer Vektor (GAP Layer)
try:
    vector_model = tf.keras.Model(
        inputs=model.inputs,
        outputs=model.get_layer("vector_layer").output,
    )
    print("Menggunakan layer: vector_layer")
except Exception as e:
    print(f"Layer 'vector_layer' tidak ditemukan ({e}), fallback ke model.layers[1].")
    vector_model = tf.keras.Model(
        inputs=model.inputs,
        outputs=model.layers[1].output,
    )

print("Kelas Label Encoder:", [str(c) for c in le.classes_])
print("Output shape vector_model:", vector_model.output_shape)


# --- HELPER ---
def pick_field(obj, candidates):
    if not obj:
        return None
    for key in candidates:
        val = obj.get(key)
        if val is not None and val != "":
            return val
    return None


def parse_price(raw_price):
    if raw_price is None or raw_price == "":
        return None
    try:
        val = float(raw_price)
        return round(val) if np.isfinite(val) and val >= 0 else None
    except (TypeError, ValueError):
        return None


def process_img(image_bytes: bytes):
    img = Image.open(io.BytesIO(image_bytes))
    # Perbaiki orientasi EXIF agar foto dari kamera HP tidak miring
    img = ImageOps.exif_transpose(img).convert("RGB").resize((224, 224))
    # Pertahankan / 255.0 jika saat training model_tailor.keras juga dibagi 255.0
    img_array = np.array(img, dtype=np.float32) / 255.0
    return np.expand_dims(img_array, axis=0)


# --- HEALTH CHECK (untuk tes koneksi IP dari browser HP) ---
@app.get("/")
def health_check():
    return {
        "status": "ok",
        "message": "TailorApp FastAPI berjalan.",
        "classes": [str(c) for c in le.classes_],
    }


# 3. --- ENDPOINT UNTUK TAILOR (UPLOAD PRODUK) ---
@app.post("/tailor/upload")
async def upload_product(
    name: str = Form(...),
    id_user: str = Form(...),
    file: UploadFile = File(...),
):
    try:
        print("1. Menerima file dari HP...")
        contents = await file.read()
        if not contents:
            return {"status": "error", "message": "File gambar kosong."}
        print(
            f"   -> Nama Produk: {name}, ID User: {id_user}, "
            f"Ukuran File: {len(contents)} bytes"
        )

        # A. AI Beraksi: Ambil Kategori & Vektor
        print("2. Menjalankan model AI (EfficientNet)...")
        input_data = process_img(contents)
        preds = model.predict(input_data, verbose=0)
        top_idx = int(np.argmax(preds[0]))
        category = str(le.classes_[top_idx])
        vector = [
            float(x) for x in vector_model.predict(input_data, verbose=0)[0]
        ]
        print(
            f"   -> Kategori Terdeteksi: {category}, Panjang Vektor: {len(vector)}"
        )

        # B. Simpan File Fisik ke Supabase Storage
        filename = f"{id_user}_{os.urandom(4).hex()}.jpg"
        content_type = file.content_type or "image/jpeg"
        print(f"3. Mengunggah foto ke Supabase Storage: {filename}...")

        supabase.storage.from_("product-images").upload(
            filename,
            contents,
            file_options={"content-type": content_type},
        )
        img_url = supabase.storage.from_("product-images").get_public_url(filename)
        print(f"   -> URL Foto: {img_url}")

        # C. Simpan Data ke Tabel 'products'
        print("4. Menyimpan data teks & vektor ke tabel 'products'...")
        data = {
            "name": name,
            "id_user": id_user,
            "kategori": category,
            "image_url": img_url,
            "embedding": vector,
        }
        db_response = supabase.table("products").insert(data).execute()

        created_product = None
        if db_response.data:
            created_product = dict(db_response.data[0])
            created_product.pop("embedding", None)

        print("5. UPLOAD SELESAI DENGAN SUKSES!")
        return {
            "status": "success",
            "message": "Sukses!",
            "kategori_terdeteksi": category,
            "url": img_url,
            "product": created_product,
        }

    except Exception as e:
        print(f"ERROR /tailor/upload: {str(e)}")
        return {"status": "error", "message": str(e)}


# 4. --- ENDPOINT UNTUK CUSTOMER (REKOMENDASI TOP PRODUK TAILOR) ---
@app.post("/customer/recommend")
async def get_recommendation(
    file: UploadFile = File(...),
    match_threshold: float = Form(0.5),
    match_count: int = Form(5),
    filter_by_category: bool = Form(True),
):
    try:
        contents = await file.read()
        if not contents:
            return {"status": "error", "message": "File gambar kosong."}

        input_data = process_img(contents)

        # Prediksi kategori + confidence + ekstraksi embedding
        preds = model.predict(input_data, verbose=0)
        probs = preds[0]
        sorted_indices = np.argsort(probs)[::-1]
        top_idx = int(sorted_indices[0])

        category = str(le.classes_[top_idx])
        confidence = round(float(probs[top_idx]), 4)
        top_predictions = [
            {
                "category": str(le.classes_[int(i)]),
                "confidence": round(float(probs[int(i)]), 4),
            }
            for i in sorted_indices[:3]
        ]

        vector = [
            float(x) for x in vector_model.predict(input_data, verbose=0)[0]
        ]
        print(
            f"[RECOMMEND] kategori={category} ({confidence * 100:.1f}%), "
            f"dim={len(vector)}, threshold={match_threshold}, "
            f"filter={filter_by_category}"
        )

        # Panggil fungsi SQL RPC (pgvector) di Supabase
        rpc_params = {
            "query_embedding": vector,
            "match_threshold": float(match_threshold),
            "match_count": int(match_count),
            "filter_category": category if filter_by_category else None,
        }
        rpc_response = supabase.rpc("match_products", rpc_params).execute()
        rpc_rows = rpc_response.data or []
        print(f"[RECOMMEND] hasil RPC: {len(rpc_rows)} produk")

        if not rpc_rows:
            return {
                "status": "success",
                "search_category": category,
                "confidence": confidence,
                "top_predictions": top_predictions,
                "results": [],
            }

        # Lengkapi detail produk & info tailor dengan tetap menjaga urutan similarity
        raw_ids = [
            row.get("id") if row.get("id") is not None else row.get("product_id")
            for row in rpc_rows
        ]
        product_ids = list(
            dict.fromkeys([pid for pid in raw_ids if pid is not None])
        )

        product_map = {}
        tailor_ids_set = set()

        if product_ids:
            prod_res = (
                supabase.table("products")
                .select("*")
                .in_("id", product_ids)
                .execute()
            )
            for raw_prod in prod_res.data or []:
                prod_copy = dict(raw_prod)
                prod_copy.pop("embedding", None)  # jangan kirim vektor panjang ke HP
                pid_key = str(prod_copy.get("id"))
                product_map[pid_key] = prod_copy
                if prod_copy.get("id_user"):
                    tailor_ids_set.add(prod_copy["id_user"])

        tailor_ids = list(tailor_ids_set)
        profile_map = {}
        atelier_map = {}

        if tailor_ids:
            prof_res = (
                supabase.table("profiles")
                .select("id, name, phone_number, avatar_url")
                .in_("id", tailor_ids)
                .execute()
            )
            for p in prof_res.data or []:
                profile_map[str(p["id"])] = p

            atelier_res = (
                supabase.table("tailor_profiles")
                .select("id_user, atelier_name, address")
                .in_("id_user", tailor_ids)
                .execute()
            )
            for a in atelier_res.data or []:
                atelier_map[str(a["id_user"])] = a

        enriched_results = []
        for row in rpc_rows:
            pid = (
                row.get("id")
                if row.get("id") is not None
                else row.get("product_id")
            )
            prod = product_map.get(str(pid), {})
            tailor_id = prod.get("id_user") or row.get("id_user")
            prof = profile_map.get(str(tailor_id), {}) if tailor_id else {}
            atelier = atelier_map.get(str(tailor_id), {}) if tailor_id else {}

            similarity = row.get("similarity")
            sim_float = (
                round(float(similarity), 4) if similarity is not None else None
            )
            match_percent = (
                round(float(similarity) * 100)
                if similarity is not None
                else None
            )

            enriched_results.append(
                {
                    "id": pid,
                    "id_user": tailor_id,
                    "name": (
                        pick_field(
                            prod,
                            ["name", "product_name", "title", "nama_produk"],
                        )
                        or row.get("name")
                        or "Produk Jahit"
                    ),
                    "kategori": (
                        pick_field(prod, ["kategori", "category", "type"])
                        or row.get("kategori")
                        or category
                    ),
                    "price": parse_price(
                        pick_field(prod, ["price", "base_price", "harga"])
                    ),
                    "description": (
                        pick_field(prod, ["description", "deskripsi", "detail"])
                        or ""
                    ),
                    "image_url": (
                        pick_field(
                            prod,
                            [
                                "image_url",
                                "photo_url",
                                "image",
                                "thumbnail_url",
                                "foto_url",
                            ],
                        )
                        or row.get("image_url")
                    ),
                    "similarity": sim_float,
                    "match_percent": match_percent,
                    "tailor": {
                        "id": tailor_id,
                        "atelier_name": (
                            atelier.get("atelier_name")
                            or prof.get("name")
                            or "Tailor"
                        ),
                        "name": prof.get("name") or "",
                        "address": atelier.get("address") or "",
                        "phone_number": prof.get("phone_number") or "",
                        "avatar_url": prof.get("avatar_url"),
                    },
                }
            )

        return {
            "status": "success",
            "search_category": category,
            "confidence": confidence,
            "top_predictions": top_predictions,
            "results": enriched_results,
        }

    except Exception as e:
        print(f"ERROR /customer/recommend: {str(e)}")
        return {"status": "error", "message": str(e)}


# 5. --- AUTH: REGISTER ---
@app.post("/register")
async def register(
    role: str = Form(...),
    name: str = Form(...),
    email: str = Form(...),
    password: str = Form(...),
):
    try:
        clean_email = email.lower().strip()

        # 1. Cek apakah email sudah pernah terdaftar sebelumnya
        check_user = (
            supabase.from_("profiles")
            .select("id, email")
            .eq("email", clean_email)
            .execute()
        )

        if check_user.data and len(check_user.data) > 0:
            return {
                "status": "error",
                "message": "Email sudah terdaftar. Silakan gunakan email lain.",
            }

        # 2. Hashing Password menggunakan Bcrypt
        salt = bcrypt.gensalt()
        hashed_password = bcrypt.hashpw(
            password.encode("utf-8"), salt
        ).decode("utf-8")

        # 3. Masukkan data ke tabel 'profiles' di Supabase
        new_user_data = {
            "name": name,
            "email": clean_email,
            "password": hashed_password,
            "role": role.lower().strip(),  # pastikan 'customer' atau 'tailor'
        }

        response = supabase.table("profiles").insert(new_user_data).execute()

        safe_users = []
        for row in response.data or []:
            row_copy = dict(row)
            row_copy.pop("password", None)
            safe_users.append(row_copy)

        return {
            "status": "success",
            "message": "Akun berhasil didaftarkan!",
            "user": safe_users,
        }

    except Exception as e:
        return {
            "status": "error",
            "message": "Terjadi kesalahan server: " + str(e),
        }


# 6. --- AUTH: LOGIN ---
@app.post("/login")
async def login(identifier: str = Form(...), password: str = Form(...)):
    try:
        clean_identifier = identifier.strip()
        clean_email_identifier = clean_identifier.lower()

        # 1. Cari user berdasarkan Email ATAU Nomor Telepon
        response = (
            supabase.from_("profiles")
            .select("*")
            .or_(
                f"email.eq.{clean_email_identifier},phone_number.eq.{clean_identifier}"
            )
            .execute()
        )

        users = response.data
        if not users or len(users) == 0:
            return {"status": "error", "message": "User tidak ditemukan"}

        user = dict(users[0])
        db_password_hash = user.get("password")

        if not db_password_hash:
            return {
                "status": "error",
                "message": "Password belum diatur di database",
            }

        # 2. Pengecekan Bcrypt
        user_bytes = password.encode("utf-8")
        hash_bytes = db_password_hash.encode("utf-8")

        if bcrypt.checkpw(user_bytes, hash_bytes):
            user.pop("password", None)  # jangan kirim hash password ke HP
            return {"status": "success", "user": user}
        else:
            return {"status": "error", "message": "Password salah"}

    except Exception as e:
        print(f"Error Login: {str(e)}")
        return {"status": "error", "message": "Terjadi kesalahan pada server"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)