'use strict';
/* =====================================================================
   AYABRIQ — version arabe. L'application est écrite en français ; ce
   module traduit ce qui s'affiche. # = un nombre. Les données saisies
   (noms, remarques) et les valeurs enregistrées restent en l'état.
   ===================================================================== */
const DICO = `Accueil|الرئيسية
Usine|المصنع
Ventes|المبيعات
Magasin|المخزن
Flotte|الأسطول
Gestion|التسيير
Tableau de bord|لوحة القيادة
Production|الإنتاج
Lots|الدفعات
Lot|الدفعة
Lot (facultatif)|الدفعة (اختياري)
Machines|الآلات
Machine|الآلة
Demandes de pièces|طلبات القطع
Demandes|الطلبات
Stocks|المخزون
Stock|المخزون
Livraisons|التسليمات
Livraison|تسليم
Commandes|الطلبيات
Clients|الزبناء
Client|الزبون
Gazoil|الكازوال
Dépenses|المصاريف
Atelier|الورشة
Pneus|العجلات
Échéances|الوثائق والآجال
Parc|المركبات
Rapports|التقارير
Coûts|التكاليف
Historique|السجل
Réglages|الإعدادات
Comptes|الحسابات
Sauvegarde|النسخ الاحتياطي
Compte|الحساب
Administrateur|المدير
Patron|صاحب المصنع
Bureau|المكتب
Chef de production|رئيس الإنتاج
Chef d'équipe|رئيس الفرقة
Pompiste|عامل الوقود
Magasinier|أمين المخزن
Gestion de l'usine|تسيير المصنع
Identifiant|اسم المستخدم
Mot de passe|كلمة المرور
Se connecter|تسجيل الدخول
Se déconnecter|تسجيل الخروج
Connexion…|جاري الدخول…
Pas de compte ? Seul l'administrateur peut en créer un.|ليس لديك حساب؟ المدير وحده يمكنه إنشاء حساب.
Identifiant ou mot de passe incorrect.|اسم المستخدم أو كلمة المرور غير صحيحة.
Ce compte est bloqué.|هذا الحساب موقوف.
Déconnecté.|تم تسجيل الخروج.
Il faut internet pour la première connexion sur cet appareil.|يلزم الإنترنت لأول دخول على هذا الجهاز.
Mettre à jour maintenant|تحديث الآن
Dernière mise à jour : #|آخر تحديث: #
Dernière mise à jour : # #|آخر تحديث: # #
# saisie(s) en attente|# إدخال في الانتظار
version #|النسخة #
# en attente d'envoi|# في انتظار الإرسال
Hors ligne|بدون إنترنت
en attente|في الانتظار
Enregistrer|حفظ
Enregistré.|تم الحفظ.
Fermer|إغلاق
Modifier|تعديل
Ajouter|إضافة
Annuler|إلغاء
Supprimer|حذف
Confirmer ?|تأكيد؟
Retirer|إزالة
Enlever|إزالة
Terminer|إنهاء
Compléter|إكمال
Chercher|بحث
Voir plus|عرض المزيد
Chargement…|جاري التحميل…
Date|التاريخ
Début|البداية
Fin|النهاية
Durée|المدة
Équipe|الفرقة
Équipes|الفرق
Équipe #|الفرقة #
Produit|المنتوج
Produits|المنتوجات
Produits finis|المنتوج النهائي
Quantité|الكمية
Quantité (kg)|الكمية (كغ)
Quantité (kWh)|الكمية (kWh)
Quantité (m³)|الكمية (م³)
Qté|الكمية
Remarque|ملاحظة
Remarque (facultatif)|ملاحظة (اختياري)
Description|الوصف
Motif|السبب
Motif / remarque|السبب / ملاحظة
Motif / bon|السبب / الوصل
Cause|السبب
État|الحالة
Type|النوع
Nom|الاسم
Nom complet|الاسم الكامل
Téléphone|الهاتف
Ville|المدينة
Adresse|العنوان
Adresse du chantier|عنوان الورش
Destination|الوجهة
Destination (facultatif)|الوجهة (اختياري)
Ville, client ou carrière|مدينة، زبون أو مقلع
Mois|الشهر
Jours|الأيام
Période|الفترة
Un jour|يوم واحد
Un mois|شهر واحد
Du … au …|من … إلى …
Du|من
Au|إلى
Jour|اليوم
Tous|الكل
Toutes|الكل
Tout|الكل
Ce mois|هذا الشهر
ce mois|هذا الشهر
Aujourd'hui|اليوم
# mois|# أشهر
12 mois|12 شهرا
Autre|أخرى
— Choisir —|— اختر —
— Aucun —|— لا شيء —
— Aucune —|— لا شيء —
— Aucune machine —|— بدون آلة —
— Aucun véhicule —|— بدون مركبة —
— Aucun / inconnu —|— غير معروف —
— À choisir —|— للاختيار —
— Non précisé —|— غير محدد —
— Choisis une machine —|— اختر آلة —
— Choisir un véhicule —|— اختر مركبة —
— Aucune / ajouter une pièce —|— لا شيء / أضف قطعة —
À traiter|يتطلب المتابعة
Rien d’urgent.|لا شيء مستعجل.
# machine(s) arrêtée(s)|# آلة متوقفة
# demande(s) de pièces en attente|# طلب قطع في الانتظار
# urgente(s)|# مستعجل
À livrer ou refuser|للتسليم أو الرفض
# article(s) sous le minimum|# قطعة تحت الحد الأدنى
Stock de briques négatif|مخزون الآجر سالب
Stock de briques bas|مخزون الآجر منخفض
Casse à # % ce mois|الكسر # % هذا الشهر
Maximum fixé : # %|الحد الأقصى: # %
Stock coke : # t|مخزون الكوك: # طن
Stock grignon : # t|مخزون الفيتور: # طن
Commander.|يجب الطلب.
Il manque des réceptions ou un inventaire.|تنقص استلامات أو جرد.
# bon(s) prévu(s) et pas chargé(s)|# وصل مبرمج لم يحمل
# camion(s) chargé(s) sans retour|# شاحنة محملة لم ترجع
# commande(s) en retard|# طلبية متأخرة
Assurance : # véhicule(s)|التأمين: # مركبة
Visite technique : # véhicule(s)|الفحص التقني: # مركبة
Agrément : # véhicule(s)|الرخصة: # مركبة
Autorisation zone interdite : # véhicule(s)|ترخيص المنطقة الممنوعة: # مركبة
Permis : # chauffeur(s)|رخصة السياقة: # سائق
Visite médicale : # chauffeur(s)|الفحص الطبي: # سائق
# véhicule(s) en panne|# مركبة معطلة
# entretien(s) dépassé(s)|# صيانة متأخرة
Aucune sauvegarde téléchargée|لا توجد أي نسخة احتياطية
Dernière sauvegarde il y a # jours|آخر نسخة احتياطية قبل # يوم
Télécharge une copie des données.|حمّل نسخة من البيانات.
Façonnage|التشكيل
Séchage|التجفيف
Four|الفرن
Énergie|الطاقة
Arrêts|التوقفات
Argile|الطين
Qualité|الجودة
nouvelle saisie|إدخال جديد
Saisies du|إدخالات يوم
Mouvement|الحركة
Casse|الكسر
Briques façonnées|الآجر المشكل
Remplie toute seule|تملأ تلقائيا
Rempli tout seul|يملأ تلقائيا
Entrée au séchoir|دخول المجفف
Sortie du séchoir|خروج المجفف
Entrée séchoir|دخول المجفف
Sortie séchoir|خروج المجفف
Entrées séchoir|دخول المجفف
Sorties séchoir|خروج المجفف
Entrée|دخول
Sortie|خروج
Enfournement|إدخال الفرن
Défournement|إخراج الفرن
Enfournées|أدخلت الفرن
Défournées|أخرجت من الفرن
Façonnées|مشكلة
Livrées|مسلمة
2e choix (déclassées)|الاختيار الثاني
1er choix|الاختيار الأول
2e choix|الاختيار الثاني
1er et 2e choix|الاختيار الأول والثاني
2e choix ce jour|الاختيار الثاني اليوم
Température (°C)|الحرارة (°C)
Humidité (%)|الرطوبة (%)
Combustible|الوقود
Coke|الكوك
Coke (four)|الكوك (الفرن)
Grignon|الفيتور
Grignon (chaudière séchoir)|الفيتور (سخان المجفف)
Électricité|الكهرباء
Eau|الماء
Consommation|استهلاك
Réception|استلام
Réception (livraison)|استلام
Inventaire|جرد
Inventaire (quantité mesurée)|جرد (كمية مقاسة)
Inventaire (quantité comptée)|جرد (كمية معدودة)
Prix (DH / tonne)|الثمن (درهم / طن)
Fournisseur|المورد
N° bon|رقم الوصل
Panne mécanique|عطل ميكانيكي
Panne électrique|عطل كهربائي
Manque d'argile|نقص الطين
Coupure de courant|انقطاع الكهرباء
Entretien|صيانة
Réglage|ضبط
Quelle panne ?|ما هو العطل؟
Ex : courroie cassée|مثال: حزام مقطوع
Pannes déjà vues sur cette machine :|أعطال سبق أن وقعت في هذه الآلة:
Aucune panne enregistrée sur cette machine.|لا يوجد عطل مسجل لهذه الآلة.
Déjà # fois.|وقع # مرات.
Dernière : #|آخر مرة: #
Dernière pièce changée :|آخر قطعة تم تغييرها:
Aucune pièce changée enregistrée.|لا توجد قطعة مغيرة مسجلة.
Aucune pièce changée enregistrée|لا توجد قطعة مغيرة مسجلة
arrêt total # h #|مجموع التوقف # س #
arrêt total # min|مجموع التوقف # د
arrêt total # jours|مجموع التوقف # يوم
en moyenne tous les # jours|في المتوسط كل # يوم
# fois|# مرات
arrêtée|متوقفة
en cours|جارية
En cours|جارية
Étape|المرحلة
Mélange|الخلط
Cuisson|الطهي
Produit fini|المنتوج النهائي
Préparation|التحضير
Emballage|التغليف
Utilités|المرافق
Briques contrôlées|الآجر المراقب
Avec défaut|به عيب
Défaut principal|العيب الرئيسي
Défauts|العيوب
Mesures|القياسات
Résultat|النتيجة
Conforme|مطابق
Non conforme|غير مطابق
Non conformes|غير مطابقة
# non conforme(s)|# غير مطابق
Action corrective|الإجراء التصحيحي
Ce qui a été fait ou réglé|ما تم فعله أو ضبطه
Contrôle qualité|مراقبة الجودة
Contrôles ce jour|مراقبات اليوم
Taux de défaut|نسبة العيوب
défauts / briques contrôlées|العيوب / الآجر المراقب
Fissure|شق
Déformation|تشوه
Éclat|تقشر
Cassure|كسر
Mauvaises dimensions|قياسات غير صحيحة
Mal cuite|طهي ناقص
Trop cuite|طهي زائد
Humidité trop forte|رطوبة مرتفعة
Carrière|المقلع
Camion|الشاحنة
Voyages|الرحلات
Tonnes|الأطنان
Sortie sans bon de livraison|خروج بدون وصل تسليم
Casse au stock|كسر في المخزون
Façonnées ce jour|المشكل اليوم
Casse façonnage|كسر التشكيل
Dans le séchoir|في المجفف
Dans le four|في الفرن
briques (toutes saisies)|آجرة (كل الإدخالات)
Casse séchage ce jour|كسر التجفيف اليوم
Défournées ce jour|المخرج من الفرن اليوم
Casse four ce jour|كسر الفرن اليوم
Coke ce jour|الكوك اليوم
Grignon ce jour|الفيتور اليوم
Électricité ce jour|الكهرباء اليوم
Eau ce jour|الماء اليوم
Arrêts ce jour|التوقفات اليوم
Argile ce jour|الطين اليوم
# voyage(s)|# رحلة
en stock|في المخزون
Aucune saisie le #|لا يوجد إدخال يوم #
Aucune saisie le #.|لا يوجد إدخال يوم #.
Façonnées aujourd'hui|المشكل اليوم
Façonnées ce mois|المشكل هذا الشهر
briques vertes|آجر أخضر
Sorties du four (bonnes)|خرج من الفرن (جيد)
Taux de casse|نسبة الكسر
toutes étapes, ce mois|كل المراحل، هذا الشهر
Stock produits finis|مخزون المنتوج النهائي
briques|آجرة
Briques|الآجر
Coke / # briques|الكوك / # آجرة
# t ce mois|# طن هذا الشهر
Grignon séchoir|فيتور المجفف
Arrêts machines|توقفات الآلات
Objectifs du mois|أهداف الشهر
Bonnes briques|الآجر الجيد
# % du mois est passé.|مضى # % من الشهر.
De la presse au stock (ce mois)|من التشكيل إلى المخزون (هذا الشهر)
# cassées|# مكسورة
Par produit (ce mois)|حسب المنتوج (هذا الشهر)
Par produit|حسب المنتوج
Sorties four|خرج من الفرن
Casse four|كسر الفرن
Arrêts par machine (ce mois)|التوقفات حسب الآلة (هذا الشهر)
Aucun arrêt ce mois-ci.|لا يوجد توقف هذا الشهر.
Comparaison des équipes|مقارنة الفرق
Briques façonnées par jour travaillé|الآجر المشكل في كل يوم عمل
Casse séchage et four|كسر التجفيف والفرن
Temps d'arrêt|مدة التوقف
La casse et les arrêts sont comptés pour l'équipe qui les a saisis, même si la cause vient d'une autre équipe.|يحسب الكسر والتوقف للفرقة التي أدخلته، ولو كان السبب من فرقة أخرى.
Aucune saisie des équipes ce mois-là.|لا يوجد إدخال للفرق في هذا الشهر.
Gazoil ce mois|الكازوال هذا الشهر
Pleins aujourd'hui|تعبئات اليوم
Gazoil extérieur|كازوال خارجي
sur ordre du patron|بأمر من صاحب المصنع
Stock cuve estimé|مخزون الخزان المقدر
Machines arrêtées maintenant|آلات متوقفة الآن
Arrêtées maintenant|متوقفة الآن
Pannes|الأعطال
Panne|عطل
Pannes répétées|أعطال متكررة
Pannes qui se répètent|الأعطال التي تتكرر
Aucune panne répétée sur cette période.|لا يوجد عطل متكرر في هذه الفترة.
Temps en panne|مدة العطل
Toutes les machines|كل الآلات
Aucune panne|لا يوجد عطل
Aucune panne sur cette période.|لا يوجد عطل في هذه الفترة.
Aucun arrêt sur cette période.|لا يوجد توقف في هذه الفترة.
Dernière panne|آخر عطل
Déclarer une panne|التصريح بعطل
Arrêtée depuis|متوقفة منذ
Arrêtée le # à #|توقفت يوم # على #
Remise en marche|إعادة التشغيل
Ce qui a été réparé|ما تم إصلاحه
Action pour éviter que ça revienne|إجراء لتفادي تكرار العطل
Pièce changée|القطعة المغيرة
Pièces changées|القطع المغيرة
Pièce|القطعة
Pièces|القطع
Changements|التغييرات
Dernier changement|آخر تغيير
Autre pièce (pas dans la liste)|قطعة أخرى (غير موجودة في القائمة)
Nom de la pièce|اسم القطعة
Réparé par|أصلحه
Pannes, de la plus fréquente à la moins fréquente|الأعطال، من الأكثر تكرارا إلى الأقل
toujours arrêtée|ما زالت متوقفة
Suivi des lots|تتبع الدفعات
Chercher un lot ou un produit|ابحث عن دفعة أو منتوج
Le lot est créé au façonnage : produit et date. Choisis-le ensuite au séchoir, au four et sur le bon de livraison pour le suivre jusqu'au client.|تنشأ الدفعة عند التشكيل: المنتوج والتاريخ. اخترها بعد ذلك في المجفف والفرن ووصل التسليم لتتبعها إلى الزبون.
Aucun lot.|لا توجد دفعة.
Briques en stock|الآجر في المخزون
Réservées|محجوز
Réservé|محجوز
Disponibles|متوفر
Disponible|متوفر
En stock|في المخزون
En stock : #|في المخزون: #
Alerte sous|تنبيه تحت
Alerte stock|تنبيه المخزون
Disponible = en stock − réservé. Réservé = bons prévus et reste à livrer des commandes ouvertes.|المتوفر = المخزون − المحجوز. المحجوز = الوصولات المبرمجة وما تبقى من الطلبيات المفتوحة.
En cours de fabrication|قيد التصنيع
Rien en cours.|لا شيء قيد التصنيع.
Pas encore saisi|لم يدخل بعد
Calculé avec les réceptions, les consommations et le dernier inventaire saisis dans Production → Énergie.|محسوب من الاستلامات والاستهلاك وآخر جرد في الإنتاج ← الطاقة.
Nouveau client|زبون جديد
Modifier le client|تعديل الزبون
Briques livrées|الآجر المسلم
Dernière|الأخيرة
Aucun client.|لا يوجد زبون.
Aucun client|لا يوجد زبون
Nouvelle commande|طلبية جديدة
Modifier la commande|تعديل الطلبية
Ouvertes|المفتوحة
Ouverte|مفتوحة
Terminée|منتهية
Annulée|ملغاة
N° commande (facultatif)|رقم الطلبية (اختياري)
À livrer pour le|التسليم قبل
Pour le #|ليوم #
en retard|متأخرة
Préparer un bon|تحضير وصل
Clôturer|إغلاق الطلبية
Marquer terminée|إنهاء الطلبية
Aucune commande.|لا توجد طلبية.
ou palettes|أو بالبالطات
Casse au chargement|كسر عند التحميل
Ajouter un produit|إضافة منتوج
Planning des chargements|برنامج التحميل
Prévus aujourd'hui|مبرمجة اليوم
En route|في الطريق
Livraisons ce mois|تسليمات هذا الشهر
Briques sorties ce mois|الآجر الخارج هذا الشهر
Nouveau bon|وصل جديد
Nouveau bon de livraison|وصل تسليم جديد
Modifier le bon|تعديل الوصل
Bons de livraison|وصولات التسليم
Camion à choisir|الشاحنة للاختيار
Camions disponibles|الشاحنات المتوفرة
libres sur #|متوفرة من #
en voyage|في رحلة
en panne|معطلة
Aucun camion occupé ou en panne.|لا توجد شاحنة مشغولة أو معطلة.
Chauffeurs|السائقون
Chauffeur|السائق
N°|الرقم
N° BL|رقم وصل التسليم
N° BL (facultatif)|رقم الوصل (اختياري)
N°, client, camion, chauffeur, destination|الرقم، الزبون، الشاحنة، السائق، الوجهة
Prévu|مبرمج
Chargé|محمل
Livré|مسلم
Annulé|ملغى
Charger|تحميل
Retour du camion|رجوع الشاحنة
Aucun bon.|لا يوجد وصل.
Remorque|مقطورة
Compteur au départ (km)|العداد عند الذهاب (كم)
Compteur au retour (km)|العداد عند الرجوع (كم)
Charge|الحمولة
Poids :|الوزن:
Poids|الوزن
Confirmer le chargement|تأكيد التحميل
Annuler le bon|إلغاء الوصل
Confirmer l’annulation ?|تأكيد الإلغاء؟
Retournées en bon état|رجعت سليمة
Cassées ou manquantes|مكسورة أو ناقصة
Marquer livré|تأكيد التسليم
Chargées|محملة
Retour|الرجوع
Distance|المسافة
Frais du voyage|مصاريف الرحلة
Gazoil estimé|الكازوال المقدر
Coût par km|التكلفة لكل كم
Imprimer ou PDF|طباعة أو PDF
Ajouter une dépense|إضافة مصروف
Dépenses de transport|مصاريف النقل
Nouvelle dépense|مصروف جديد
Dépenses du mois|مصاريف الشهر
Avances à justifier|تسبيقات للتبرير
# chauffeur(s)|# سائق
Solde DH|الرصيد بالدرهم
Solde = avances données − avances rendues − dépenses payées avec l'avance.|الرصيد = التسبيقات المعطاة − المرجعة − المصاريف المؤداة بالتسبيق.
Aucune avance ouverte.|لا يوجد تسبيق مفتوح.
Par type|حسب النوع
Coût des voyages|تكلفة الرحلات
Gazoil estimé DH|الكازوال المقدر (درهم)
Frais DH|المصاريف (درهم)
DH / km|درهم / كم
DH / # briques|درهم / # آجرة
DH / #|درهم / #
Montant DH|المبلغ (درهم)
Montant (DH)|المبلغ (درهم)
Gazoil estimé = distance × consommation moyenne du camion × prix du gazoil. Il manque quand les compteurs du voyage ou la consommation ne sont pas connus.|الكازوال المقدر = المسافة × متوسط استهلاك الشاحنة × ثمن الكازوال. لا يظهر إذا كان العداد أو الاستهلاك غير معروف.
Aucune dépense ce mois-ci.|لا يوجد مصروف هذا الشهر.
Aucun voyage ce mois-ci.|لا توجد رحلة هذا الشهر.
Péage|الطريق السيار
Avance donnée|تسبيق معطى
Avance rendue|تسبيق مرجع
Repas / hébergement|أكل / مبيت
Réparation en route|إصلاح في الطريق
Déchargement|التفريغ
Amende|غرامة
Lavage|غسيل
Payé avec|الأداء من
La caisse|الصندوق
L'avance du chauffeur|تسبيق السائق
Payé avec l’avance|مؤدى من التسبيق
Voyage (BL)|الرحلة (الوصل)
Véhicule|المركبة
Véhicules|المركبات
Véhicules et engins|المركبات والآليات
Matricule|رقم اللوحة
Matricule (facultatif)|رقم اللوحة (اختياري)
Marque|العلامة
Marque / modèle|العلامة / الطراز
Compteur|العداد
Compteur (km)|العداد (كم)
Compteur (heures)|العداد (ساعات)
Compteur actuel|العداد الحالي
Compteur de départ|عداد البداية
Essieux|المحاور
# essieux|# محاور
Charge utile (kg)|الحمولة المسموحة (كغ)
Conso normale|الاستهلاك العادي
Conso normale (L/100 ou L/h)|الاستهلاك العادي (ل/100 أو ل/س)
Assurance|التأمين
Visite technique|الفحص التقني
Visite|الفحص
Agrément|الرخصة
Autorisation zone interdite|ترخيص المنطقة الممنوعة
Fin assurance|نهاية التأمين
Fin visite|نهاية الفحص
Fin visite technique|نهاية الفحص التقني
Fin agrément|نهاية الرخصة
Fin autorisation|نهاية الترخيص
Fin autorisation (zone interdite)|نهاية ترخيص المنطقة الممنوعة
Permis|رخصة السياقة
Fin permis|نهاية الرخصة
Fin du permis|نهاية رخصة السياقة
Visite médicale|الفحص الطبي
Fin visite médicale|نهاية الفحص الطبي
Ajouter un véhicule|إضافة مركبة
Ajouter un chauffeur|إضافة سائق
Retirer du parc|إزالة من الأسطول
Camion porteur|شاحنة
Tracteur routier|جرار
Semi-remorque|نصف مقطورة
Chargeuse / Trax|تراكس
Trax|تراكس
Pelle (Poclain)|بوكلان
Poclain|بوكلان
Chariot (Clark)|كلارك
Clark|كلارك
Pick-up|بيكوب
Porte-char (potchar)|بورت شار
Voiture|سيارة
Autre engin|آلية أخرى
Nouveau plein|تعبئة جديدة
Type de véhicule|نوع المركبة
Affectation|الاستعمال
Litres|اللترات
Prix / litre (DH)|ثمن اللتر (درهم)
Source|المصدر
Cuve usine|خزان المصنع
Cuve de l'usine|خزان المصنع
Station|محطة
Compteur changé / chiffre inhabituel confirmé|العداد تغير / تأكيد رقم غير عادي
Enregistrer le plein|حفظ التعبئة
Choisis un véhicule pour voir son dernier plein.|اختر مركبة لرؤية آخر تعبئة.
Derniers pleins|آخر التعبئات
Réception citerne|استلام صهريج
Jaugeage (mesure réelle)|قياس الخزان
Stock estimé|المخزون المقدر
Suivi de la flotte|تتبع الأسطول
Alertes|التنبيهات
Coût par véhicule|التكلفة حسب المركبة
Coût total|التكلفة الإجمالية
Consommation et coûts par véhicule|الاستهلاك والتكاليف حسب المركبة
Gazoil par destination|الكازوال حسب الوجهة
Gazoil par chauffeur|الكازوال حسب السائق
Parcouru|المقطوع
Conso|الاستهلاك
Normale|عادية
Immobilisés|متوقفة
Pneus et jantes|العجلات والجنوط
Aucune alerte|لا يوجد تنبيه
Rien ce mois-ci.|لا شيء هذا الشهر.
Véhicules immobilisés|مركبات متوقفة
Aucun véhicule immobilisé.|لا توجد مركبة متوقفة.
Depuis|منذ
Lieu|المكان
Déclarer une panne ou un entretien|التصريح بعطل أو صيانة
Coût pièces (DH)|ثمن القطع (درهم)
Main d'œuvre (DH)|اليد العاملة (درهم)
En cours (véhicule immobilisé)|جار (المركبة متوقفة)
Déjà réparé|تم الإصلاح
Réparé|تم الإصلاح
Marquer réparé|تأكيد الإصلاح
Ce qui a été fait :|ما تم إنجازه:
Entretien préventif|الصيانة الوقائية
Entretiens|الصيانات
Entretien / vidange|صيانة / تغيير الزيت
Vidange moteur|تغيير زيت المحرك
Filtre à gazoil|مصفاة الكازوال
Filtre à air|مصفاة الهواء
Graissage|التشحيم
Contrôle freins|مراقبة الفرامل
Contrôle général|مراقبة عامة
Huile et filtre hydraulique|زيت ومصفاة الهيدروليك
pas saisi|غير مدخل
dans # km|بعد # كم
dépassé de # km|متأخرة بـ # كم
dans # h|بعد # ساعة
dépassé de # h|متأخرة بـ # ساعة
dans # j|بعد # يوم
dépassé de # j|متأخرة بـ # يوم
Historique des pannes|سجل الأعطال
Moteur|المحرك
Boîte / embrayage|علبة السرعة / القابض
Freins|الفرامل
Hydraulique|الهيدروليك
Suspension / direction|التعليق / المقود
Pont / transmission|ناقل الحركة
Refroidissement|التبريد
Carrosserie / cabine|الهيكل / المقصورة
Demandes de pièces à traiter|طلبات القطع للمعالجة
Demandes de pièces en attente|طلبات القطع في الانتظار
Mouvement de stock|حركة المخزون
Entrée (achat reçu)|دخول (شراء)
Sortie (pièce donnée)|خروج (قطعة مسلمة)
Retour au magasin|رجوع إلى المخزن
Article|القطعة
Articles|القطع
Nouvel article|قطعة جديدة
Prix unitaire (DH)|ثمن الوحدة (درهم)
N° facture / BL|رقم الفاتورة / الوصل
Pièces par machine|القطع حسب الآلة
Derniers mouvements|آخر الحركات
Catégorie|الصنف
Emplacement|الموقع
Minimum|الحد الأدنى
Prix moyen|الثمن المتوسط
Référence|المرجع
Livrer|تسليم
Refuser|رفض
Quantité livrée|الكمية المسلمة
Livrer la demande|تسليم الطلب
Refuser la demande|رفض الطلب
Confirmer la livraison|تأكيد التسليم
Raison du refus|سبب الرفض
Nouvelle demande de pièce|طلب قطعة جديد
Mes demandes|طلباتي
Demandé le|تاريخ الطلب
Réponse du magasin|جواب المخزن
En attente|في الانتظار
Livrée|مسلمة
Refusée|مرفوضة
Urgence|الاستعجال
Urgente|مستعجلة
Machine arrêtée|الآلة متوقفة
Usure|تآكل
Ce qui s'est passé|ماذا وقع
Envoyer au magasin|إرسال إلى المخزن
Demande envoyée au magasin.|تم إرسال الطلب إلى المخزن.
Choisis d'abord la machine.|اختر الآلة أولا.
La demande est enregistrée avec ton nom, la date et l'heure. Le magasinier la livre ou la refuse, et sa réponse est enregistrée aussi.|يسجل الطلب باسمك مع التاريخ والساعة. أمين المخزن يسلم أو يرفض، ويسجل جوابه أيضا.
Résumé|الملخص
Télécharger Excel|تحميل Excel
Indicateur|المؤشر
Écart|الفرق
Formule|طريقة الحساب
Contenu du fichier|محتوى الملف
# ligne(s)|# سطر
Pour un PDF : « Imprimer ou PDF », puis choisis « Enregistrer au format PDF » dans la fenêtre d'impression.|للحصول على PDF: اضغط «طباعة أو PDF» ثم اختر الحفظ بصيغة PDF في نافذة الطباعة.
Bonnes briques sorties du four|الآجر الجيد الخارج من الفرن
dont 2e choix|منه الاختيار الثاني
Casse totale|مجموع الكسر
Taux de casse (%)|نسبة الكسر (%)
Arrêts (heures)|التوقفات (ساعات)
Briques sorties|الآجر الخارج
Coûts de production|تكاليف الإنتاج
Coût pour # briques|تكلفة # آجرة
Total du mois|مجموع الشهر
incomplet|غير مكتمل
Calcul du mois|حساب الشهر
Poste|البند
Calcul|الحساب
prix manquant|الثمن ناقص
Montant du mois|مبلغ الشهر
Main d’œuvre|اليد العاملة
Entretien usine|صيانة المصنع
Pièces de rechange|قطع الغيار
Sorties du magasin pour les machines|القطع الخارجة من المخزن للآلات
Autres charges|مصاريف أخرى
Prix et charges|الأثمان والمصاريف
Argile (DH / tonne)|الطين (درهم / طن)
Coke (DH / tonne)|الكوك (درهم / طن)
Grignon (DH / tonne)|الفيتور (درهم / طن)
Électricité (DH / kWh)|الكهرباء (درهم / kWh)
Eau (DH / m³)|الماء (درهم / م³)
Main d’œuvre du mois (DH)|اليد العاملة للشهر (درهم)
Entretien usine du mois (DH)|صيانة المصنع للشهر (درهم)
Autres charges du mois (DH)|مصاريف أخرى للشهر (درهم)
Historique des modifications|سجل التعديلات
Quand|متى
Qui|من
Action|العملية
Détail|التفاصيل
Quoi|ماذا
Ajout|إضافة
Modification|تعديل
Suppression|حذف
Toutes les personnes|كل الأشخاص
Sauvegarder|حفظ نسخة
Télécharger la sauvegarde|تحميل النسخة الاحتياطية
Copie lisible dans Excel|نسخة مقروءة في Excel
Restaurer|استرجاع
Restaurer les lignes manquantes|استرجاع الأسطر الناقصة
Confirmer la restauration ?|تأكيد الاسترجاع؟
Remet les lignes qui ont disparu de la base. Les lignes qui existent encore ne sont jamais modifiées. Les comptes et leurs mots de passe ne sont pas dans le fichier.|يعيد الأسطر التي اختفت من قاعدة البيانات. الأسطر الموجودة لا تتغير أبدا. الحسابات وكلمات المرور غير موجودة في الملف.
Le fichier contient toutes les données, sans les mots de passe. Garde-le sur une clé USB ou un disque, une fois par semaine.|يحتوي الملف على كل البيانات بدون كلمات المرور. احتفظ به في مفتاح USB أو قرص مرة كل أسبوع.
Société (en-tête des bons)|الشركة (رأس الوصولات)
Bonnes briques sorties du four|الآجر الجيد الخارج من الفرن
Casse maximum (%)|الحد الأقصى للكسر (%)
Papiers des véhicules : jours avant|وثائق المركبات: عدد الأيام قبل
Permis et visite médicale : jours avant|رخصة السياقة والفحص الطبي: عدد الأيام قبل
Stock coke sous (kg)|مخزون الكوك تحت (كغ)
Stock grignon sous (kg)|مخزون الفيتور تحت (كغ)
Intervalles d’entretien|فترات الصيانة
Camions|الشاحنات
Engins|الآليات
Remorques|المقطورات
Gazoil et cuve|الكازوال والخزان
Fours|الأفران
Dimensions|القياسات
Code|الرمز
Briques / palette|آجر / بالطة
Briques / wagon|آجر / عربة
Poids (kg)|الوزن (كغ)
Poids d'une brique cuite (kg)|وزن الآجرة المطهوة (كغ)
Alerte stock sous (briques)|تنبيه المخزون تحت (آجرة)
Objectif par jour (briques)|الهدف في اليوم (آجرة)
Les comptes|الحسابات
Nouveau compte|حساب جديد
Rôle|الدور
Créer le compte|إنشاء الحساب
Mot de passe (# caractères minimum)|كلمة المرور (# أحرف على الأقل)
Choisis la machine.|اختر الآلة.
Choisis le produit.|اختر المنتوج.
Choisis l'équipe.|اختر الفرقة.
Choisis le chauffeur.|اختر السائق.
Choisis le camion et le chauffeur.|اختر الشاحنة والسائق.
Choisis le type de véhicule.|اختر نوع المركبة.
Choisis l'affectation.|اختر الاستعمال.
Choisis un véhicule.|اختر مركبة.
Choisis le défaut principal.|اختر العيب الرئيسي.
Choisis le client ou écris la destination.|اختر الزبون أو اكتب الوجهة.
Choisis le produit et la quantité de chaque ligne.|اختر المنتوج والكمية في كل سطر.
Choisis le véhicule et écris le compteur.|اختر المركبة واكتب العداد.
Indique la date.|أدخل التاريخ.
Indique la quantité.|أدخل الكمية.
Indique les litres.|أدخل اللترات.
Écris quelle panne.|اكتب ما هو العطل.
Écris les litres et le prix.|اكتب اللترات والثمن.
Coche ce qui a été fait.|حدد ما تم إنجازه.
Explique ce qui s'est passé.|اشرح ماذا وقع.
La casse ne peut pas dépasser la quantité.|لا يمكن أن يتجاوز الكسر الكمية.
Casse et 2e choix ne peuvent pas dépasser la quantité.|لا يمكن أن يتجاوز الكسر والاختيار الثاني الكمية.
Il y a plus de défauts que de briques contrôlées.|عدد العيوب أكبر من عدد الآجر المراقب.
Le compteur au retour est plus petit que celui du départ.|عداد الرجوع أصغر من عداد الذهاب.
Retours et casse dépassent la quantité chargée.|الرجوع والكسر يتجاوزان الكمية المحملة.
Ce client existe déjà.|هذا الزبون موجود.
Ce matricule existe déjà.|هذا الرقم موجود.
Ce chauffeur existe déjà.|هذا السائق موجود.
Pour une livraison, la destination et le N° BL sont obligatoires.|للتسليم، الوجهة ورقم الوصل إجباريان.
Janvier|يناير
Février|فبراير
Mars|مارس
Avril|أبريل
Mai|ماي
Juin|يونيو
Juillet|يوليوز
Août|غشت
Septembre|شتنبر
Octobre|أكتوبر
Novembre|نونبر
Décembre|دجنبر
Lun|الإثنين
Mar|الثلاثاء
Mer|الأربعاء
Jeu|الخميس
Ven|الجمعة
Sam|السبت
Dim|الأحد
# h #|# س #
# min|# د
# jours|# أيام
# km|# كم
# t|# طن
# DH|# درهم
# L|# ل
# kg|# كغ
# pal.|# بالطة
# expirée(s)|# منتهية
expirée(s)|منتهية
Assurance expiré(e)|التأمين منتهي
# intervention(s)|# تدخل
# opération(s)|# عملية
# plein(s)|# تعبئة
# km suivis|# كم متتبعة
# kWh × — DH|# kWh × — درهم
# m³ × — DH|# م³ × — درهم
# t × — DH|# طن × — درهم
# kWh × # DH|# kWh × # درهم
# m³ × # DH|# م³ × # درهم
# t × # DH|# طن × # درهم
casse #|كسر #
2e choix #|الاختيار الثاني #
# véhicule(s) sans entretien saisi. Pour lancer le calcul, enregistre le dernier entretien : type « Entretien / vidange », avec le compteur.|# مركبة بدون صيانة مدخلة. لبدء الحساب سجل آخر صيانة: نوع «صيانة / تغيير الزيت» مع العداد.
(sans destination)|(بدون وجهة)
AR droite ext.|خلفي يمين خارجي
AR droite int.|خلفي يمين داخلي
AR gauche ext.|خلفي يسار خارجي
AR gauche int.|خلفي يسار داخلي
AV droite|أمامي يمين
AV gauche|أمامي يسار
Roue de secours|عجلة الاحتياط
Alerte cuve sous (L)|تنبيه الخزان تحت (ل)
Aucun historique.|لا يوجد سجل.
Aucun pneu en fin de vie.|لا توجد عجلة في نهاية عمرها.
Aucun prix saisi. Tant que c’est vide, le coût est incomplet.|لم يدخل أي ثمن. ما دام فارغا فالتكلفة غير مكتملة.
Valeurs de ce mois.|قيم هذا الشهر.
Aucun renouvellement enregistré.|لا يوجد تجديد مسجل.
Aucune sauvegarde pour le moment.|لا توجد نسخة احتياطية حتى الآن.
Bons chargés ou livrés|الوصولات المحملة أو المسلمة
Casse totale ÷ (façonnées + casse façonnage)|مجموع الكسر ÷ (المشكل + كسر التشكيل)
Ce qui ne va pas, ce qui a été fait|ما هو المشكل وما تم فعله
Chacun se connecte avec son|كل واحد يدخل بـ
identifiant|اسم المستخدم
et son mot de passe. Personne ne peut créer de compte à part l'administrateur.|وكلمة المرور. لا أحد يمكنه إنشاء حساب غير المدير.
Changement neuf|عجلة جديدة
Occasion / rechapé|مستعملة / مجددة
Changé :|تم تغيير:
Chargées − retournées|المحملة − المرجعة
Chercher matricule, destination, BL|ابحث عن رقم اللوحة، الوجهة، الوصل
Chercher matricule, type, description|ابحث عن رقم اللوحة، النوع، الوصف
Chercher un article|ابحث عن قطعة
Choisis un article pour voir son stock.|اختر قطعة لرؤية مخزونها.
Choisis un véhicule et un document.|اختر مركبة ووثيقة.
Choisis un véhicule et une position.|اختر مركبة وموضعا.
Choisis un véhicule pour voir chaque roue : marque, date de pose et usure.|اختر مركبة لرؤية كل عجلة: العلامة، تاريخ التركيب والتآكل.
Choisis une machine pour voir ses pièces de rechange.|اختر آلة لرؤية قطع غيارها.
Coke consommé ÷ bonnes briques × #|الكوك المستهلك ÷ الآجر الجيد × #
Comparaison des marques|مقارنة العلامات
Conso moyenne camions|متوسط استهلاك الشاحنات
Consommation saisie|الاستهلاك المدخل
Coupure / choc|قطع / صدمة
Coût|التكلفة
Coût (DH)|التكلفة (درهم)
Crevaison|ثقب
Éclatement|انفجار
Dans le mois|خلال الشهر
Dans les # jours|خلال # أيام
Date de fin|تاريخ النهاية
Date du renouvellement|تاريخ التجديد
Date du stock de départ|تاريخ مخزون البداية
Dates manquantes|تواريخ ناقصة
Demandes en attente|طلبات في الانتظار
Depuis # jour(s), le #|منذ # يوم، في #
Expire dans # jour(s), le #|تنتهي بعد # يوم، في #
Expire dans # j, le #|تنتهي بعد # يوم، في #
Expiré depuis # j|منتهية منذ # يوم
Derniers changements|آخر التغييرات
Dimension|القياس
Document|الوثيقة
Donne l'identifiant et le mot de passe à la personne. Le chef d'équipe doit avoir une équipe.|أعط اسم المستخدم وكلمة المرور للشخص. رئيس الفرقة يجب أن تكون له فرقة.
Durée moyenne d'un pneu|متوسط عمر العجلة
Déclarées au défournement|المصرح بها عند إخراج الفرن
Défournées − casse du four|المخرج من الفرن − كسر الفرن
Ex : roulement du moteur cassé, la machine fait du bruit|مثال: رولمان المحرك مكسور والآلة تصدر صوتا
Expirés|منتهية
Façonnage + séchage + four|التشكيل + التجفيف + الفرن
Garage usine, route, garage extérieur…|ورشة المصنع، الطريق، ورشة خارجية…
Gazoil DH|الكازوال (درهم)
Gazoil (DH)|الكازوال (درهم)
Gazoil (L)|الكازوال (ل)
Coke (kg / # briques)|الكوك (كغ / # آجرة)
Grignon (t)|الفيتور (طن)
Électricité (kWh)|الكهرباء (kWh)
Eau (m³)|الماء (م³)
Argile (t)|الطين (طن)
Dépenses de transport (DH)|مصاريف النقل (درهم)
Pannes véhicules (DH)|أعطال المركبات (درهم)
Pannes véhicules|أعطال المركبات
Historique des renouvellements|سجل التجديدات
Il faut au moins un pneu remplacé (avec compteur et prix) pour comparer.|يلزم تغيير عجلة واحدة على الأقل (مع العداد والثمن) للمقارنة.
Jante|الجنط
Jante fissurée / voilée|جنط مشقوق / معوج
Km|كم
Km actuel|الكيلومترات الحالية
Km faits|الكيلومترات المقطوعة
Km moyen|متوسط الكيلومترات
Le total est réparti selon le poids de chaque produit.|يوزع المجموع حسب وزن كل منتوج.
Le total est réparti selon le nombre de briques. Pour une répartition plus juste, règle le poids de chaque brique dans Réglages → Produits.|يوزع المجموع حسب عدد الآجر. لتوزيع أدق أدخل وزن كل آجرة في الإعدادات ← المنتوجات.
Litres × prix|اللترات × الثمن
Machine / fournisseur|الآلة / المورد
Mouvements du magasin|حركات المخزن
Articles du magasin|قطع المخزن
Nom de la personne|اسم الشخص
Nom et référence de la pièce|اسم ومرجع القطعة
Nouvelle date de fin|تاريخ النهاية الجديد
Nouvelle fin|النهاية الجديدة
N° de série|الرقم التسلسلي
Opération|العملية
Organisme|الهيئة
Pannes DH|الأعطال (درهم)
Pneus DH|العجلات (درهم)
Pannes ce mois|أعطال هذا الشهر
Papiers|الوثائق
Permutation|تبديل المواضع
Personne qui ne travaille pas à l'usine : gazoil donné|شخص لا يعمل في المصنع: كازوال معطى
Pièces + main d’œuvre|القطع + اليد العاملة
Pleins|التعبئات
Pneu|عجلة
Pneu + jante|عجلة + جنط
Pneus d'un véhicule|عجلات مركبة
Pneus à surveiller|عجلات للمراقبة
Position|الموضع
Vers la position|إلى الموضع
Posé le|تاريخ التركيب
Prix d'achat (DH)|ثمن الشراء (درهم)
Prix gazoil par défaut (DH/L)|ثمن الكازوال المعتاد (درهم/ل)
Quantité en stock aujourd'hui|الكمية في المخزون اليوم
Renouveler un document|تجديد وثيقة
Rien pour l'instant.|لا شيء الآن.
Réparation|الإصلاح
Saisir un changement|إدخال تغيير
Sans les avances|بدون التسبيقات
Somme des durées d’arrêt|مجموع مدد التوقف
Somme des pleins|مجموع التعبئات
Somme des saisies de façonnage|مجموع إدخالات التشكيل
Stock actuel|المخزون الحالي
Stock cuve de départ (L)|مخزون الخزان عند البداية (ل)
Stock minimum (alerte)|الحد الأدنى للمخزون (تنبيه)
Tonnes reçues de la carrière|الأطنان المستلمة من المقلع
Tous les véhicules|كل المركبات
Unité|الوحدة
Valeur du stock|قيمة المخزون
À changer|للتغيير
À commander|للطلب
À renouveler|للتجديد
À saisir|للإدخال
À surveiller|للمراقبة
à compléter|للإكمال
à prévoir|للبرمجة
à renouveler maintenant|للتجديد الآن
durée de vie dépassée|تجاوزت عمرها
en ce moment|حاليا
gazoil + pannes + pneus|الكازوال + الأعطال + العجلات
panne en cours|عطل جار
plus de # %|أكثر من # %
sous le minimum|تحت الحد الأدنى
Sorties|الخروج
Nouvelle sortie|خروج جديد
Modifier la sortie|تعديل الخروج
Sorties enregistrées|عمليات الخروج المسجلة
Enregistrer la sortie|تسجيل الخروج من المخزون
N° BL ou référence|رقم الوصل أو المرجع
Ajouter une référence|إضافة مرجع
Aucune sortie.|لا يوجد خروج.
Reste : #|الباقي: #
Briques sorties aujourd'hui|الآجر الخارج اليوم
Sorties aujourd'hui|الخروج اليوم
Sorties ce mois|الخروج هذا الشهر
# BL|# وصل
Écris le N° BL.|اكتب رقم الوصل.
BL # enregistré.|تم تسجيل الوصل #.
BL # enregistré. Gardé sur cet appareil, envoi dès le retour d’internet.|تم تسجيل الوصل #. محفوظ على هذا الجهاز ويرسل عند عودة الإنترنت.
BL# enregistré. Gardé sur cet appareil, envoi dès le retour d’internet.|تم تسجيل الوصل #. محفوظ على هذا الجهاز ويرسل عند عودة الإنترنت.
BL# enregistré.|تم تسجيل الوصل #.
BL# existe déjà.|الوصل # موجود من قبل.
BL # existe déjà.|الوصل # موجود من قبل.
Choisis la référence et la quantité de chaque ligne.|اختر المرجع والكمية لكل سطر.
Stock insuffisant|المخزون غير كاف
Enregistrer quand même ?|هل تريد التسجيل رغم ذلك؟
Défournement (sortie de pince)|إخراج الفرن (خروج الملقط)
Le stock monte avec la sortie de pince (Production → Four → Défournement) et baisse avec chaque sortie enregistrée.|يزيد المخزون مع خروج الملقط (الإنتاج ← الفرن ← إخراج الفرن) وينقص مع كل خروج مسجل.
Le lot est créé au façonnage : produit et date. Choisis-le ensuite au séchoir et au four pour le suivre.|تنشأ الدفعة عند التشكيل: المنتوج والتاريخ. اخترها بعد ذلك في المجفف والفرن لتتبعها.
Société (en-tête des rapports)|الشركة (رأس التقارير)
BL sortis|الوصولات الخارجة
Nombre de sorties|عدد عمليات الخروج
Somme des sorties|مجموع الخروج
DH|درهم`;
const LANGUE = (() => { try { return localStorage.getItem('ayabriq-langue') || 'fr'; } catch (e) { return 'fr'; } })();
const AR = new Map(LANGUE === 'ar' ? DICO.split('\n').map(l => l.split('|')) : []);
const NB = /\d+(?:[\u202f\u00a0 .,/:]\d+)*/g;
function trad(s) {
  if (!s || !/[A-Za-zÀ-ÿ]{1}/.test(s)) return s;
  const t = s.trim().replace(/\s+/g, ' ').replace(/ /g, ' '), av = s.match(/^\s*/)[0], ap = s.match(/\s*$/)[0];
  const seg = x => {
    if (AR.has(x)) return AR.get(x);
    const n = x.match(NB) || [], k = x.replace(NB, '#');
    if (n.length && AR.has(k)) { let i = 0; return AR.get(k).replace(/#/g, () => n[i++]); }
    const m = /^([A-Za-zÀ-ÿ]+) (\d{4}|\d\d\/\d\d)$/.exec(x); if (m && AR.has(m[1])) return AR.get(m[1]) + ' ' + m[2];
    for (const sep of [' · ', ' : ', ', ', ' (']) { const i = x.indexOf(sep); if (i > 0) { const a = seg(x.slice(0, i)), b = seg(x.slice(i + sep.length)); if (a !== x.slice(0, i) || b !== x.slice(i + sep.length)) return a + (sep === ' : ' ? ': ' : sep) + b; } }
    if (/^· /.test(x)) return '· ' + seg(x.slice(2)); if (/[:.]$/.test(x)) { const b = x.slice(0, -1).trim(); if (AR.has(b)) return AR.get(b) + x.slice(-1); }
    return x;
  };
  const r = seg(t); return r === t ? s : av + r + ap;
}
// un matricule (9159-B-7) garde son ordre de lecture au milieu de l'arabe
const isoler = s => s.replace(/(^|[^\u2066\d])(\d+-[A-Z]{1,2}-\d+)/g, '$1\u2066$2\u2069');
function traduire(rac) {
  const texte = n => { const p = n.parentElement; if (!p || p.closest('script,style,textarea,#impr,#langBtn')) return; if (p.tagName === 'OPTION' && !p.hasAttribute('value')) p.value = p.textContent; const v = isoler(trad(n.data)); if (v !== n.data) n.data = v; };
  if (rac.nodeType === 3) return texte(rac);
  if (rac.nodeType !== 1) return;
  const w = document.createTreeWalker(rac, NodeFilter.SHOW_TEXT), L = []; while (w.nextNode()) L.push(w.currentNode); L.forEach(texte);
  for (const e of [rac, ...rac.querySelectorAll('[placeholder],[aria-label],[data-l]')]) for (const a of ['placeholder', 'aria-label', 'data-l']) { const v = e.getAttribute(a); if (v) { const z = trad(v); if (z !== v) e.setAttribute(a, z); } }
}
$('#langBtn').onclick = () => { try { localStorage.setItem('ayabriq-langue', LANGUE === 'ar' ? 'fr' : 'ar'); } catch (e) { /* stockage bloqué */ } location.reload(); };
if (LANGUE === 'ar') {
  document.documentElement.lang = 'ar'; document.documentElement.dir = 'rtl'; $('#langBtn').textContent = 'Français'; $('#langBtn').lang = 'fr';
  traduire(document.body);
  new MutationObserver(M => { for (const m of M) { if (m.type === 'childList') m.addedNodes.forEach(traduire); else if (m.type === 'characterData') traduire(m.target); else { const v = m.target.getAttribute(m.attributeName), z = v && trad(v); if (v && z !== v) m.target.setAttribute(m.attributeName, z); } } }).observe(document.body, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'data-l', 'aria-label']});
}
