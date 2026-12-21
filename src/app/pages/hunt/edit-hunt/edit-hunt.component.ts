import { Component, OnInit } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { RestApiService } from '../../../services/api/rest-api.service';
import { NgxSpinnerService } from 'ngx-spinner';
import { HelperService } from '../../../services/helper/helper.service';
import { ActivatedRoute, Router } from '@angular/router';
import { SafeUrl } from '@angular/platform-browser';
import { TranslateService } from '@ngx-translate/core';
import Swal from 'sweetalert2';
import moment from 'moment';
import { assertMinWidth, generatePdfPreview, isJpegOrPng, isPdf } from '../../../services/media/adventure-media';

@Component({
  selector: 'app-edit-hunt',
  templateUrl: './edit-hunt.component.html',
  styleUrl: './edit-hunt.component.scss'
})
export class EditHuntComponent implements OnInit {
  questForm: FormGroup | any;
  submitted = false;
  allCreatures: any = [];
  optionFiles: (File | undefined)[] = [];
  reward: File | undefined = undefined;
  rewardPreview: File | undefined = undefined;
  rewardPreviewManual = false;
  existingRewardPreview = '';
  listImage: File | undefined = undefined;
  listImagePreview: string | null = null;
  currentListImage: string | null = null;
  Id = "";
  rewardFile="";
  public QrCode: string = "";
  public qrCodeDownloadLink: SafeUrl = "";
  readonly priceLevels = ['1.99', '2.99', '4.99', '6.99', '9.99'];
  readonly defaultImages = [
    { value: 'chest', labelKey: 'FORMS.DEFAULT_IMAGE_CHEST' },
    { value: 'map', labelKey: 'FORMS.DEFAULT_IMAGE_MAP' },
    { value: 'compass', labelKey: 'FORMS.DEFAULT_IMAGE_COMPASS' },
    { value: 'door', labelKey: 'FORMS.DEFAULT_IMAGE_DOOR' },
  ];

  get isPremiumHunt(): boolean {
    const v = this.questForm?.get('premium_hunt')?.value;
    return v === true || v === 'true';
  }
  
  constructor(
    private api: RestApiService, 
    private sp: NgxSpinnerService, 
    private helper: HelperService,
    public router: Router, 
    private fb: FormBuilder, 
    private route: ActivatedRoute,
    public translate: TranslateService
  ) {
      this.route.queryParams.subscribe(params => {
        if (params && Object.keys(params).length > 0) {
          this.Id = params['Id'];
        }
      });
  }

  onChangeURL(url: SafeUrl) {
    this.qrCodeDownloadLink = url;
  }

  // Custom validators
  validateLatitude(control: AbstractControl): ValidationErrors | null {
    if (!control.value || control.value === '' || control.value === null || control.value === undefined) {
      return { required: true };
    }
    
    // Convert to string first to catch "0000", "0", etc.
    const valueStr = String(control.value).trim();
    if (valueStr === '' || valueStr === '0' || valueStr === '0000') {
      return { invalidLatitude: true };
    }
    
    const lat = parseFloat(control.value);
    // Reject NaN, out of range, or exactly zero
    if (isNaN(lat) || lat < -90 || lat > 90 || lat === 0) {
      return { invalidLatitude: true };
    }
    return null;
  }

  validateLongitude(control: AbstractControl): ValidationErrors | null {
    if (!control.value || control.value === '' || control.value === null || control.value === undefined) {
      return { required: true };
    }
    
    // Convert to string first to catch "0000", "0", etc.
    const valueStr = String(control.value).trim();
    if (valueStr === '' || valueStr === '0' || valueStr === '0000') {
      return { invalidLongitude: true };
    }
    
    const lng = parseFloat(control.value);
    // Reject NaN, out of range, or exactly zero
    if (isNaN(lng) || lng < -180 || lng > 180 || lng === 0) {
      return { invalidLongitude: true };
    }
    return null;
  }

  dateRangeValidator(control: AbstractControl): ValidationErrors | null {
    const startDate = control.get('treasure_hunt_start_date')?.value;
    const endDate = control.get('treasure_hunt_end_date')?.value;
    
    if (!startDate || !endDate) {
      return null;
    }
    
    const start = new Date(startDate);
    const end = new Date(endDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    // Check if start date is in the past
    if (start < today) {
      return { pastStartDate: true };
    }
    
    // Check if end date is before start date
    if (end < start) {
      return { endBeforeStart: true };
    }
    
    return null;
  }

  preventNegativeInput(event: KeyboardEvent) {
    const invalidKeys = ['-', '+', 'e', 'E'];
    if (invalidKeys.includes(event.key)) {
      event.preventDefault();
    }
  }

  validateNumberInput(event: any, fieldName: string, minValue: number = 0) {
    const input = event.target;
    let value = input.value;
    
    if (value.includes('-')) {
      value = value.replace(/-/g, '');
    }
    
    const numValue = parseInt(value, 10);
    
    if (isNaN(numValue) || value === '' || numValue < minValue) {
      input.value = minValue;
      this.questForm.patchValue({ [fieldName]: minValue });
    } else {
      const wholeNumber = Math.floor(numValue);
      input.value = wholeNumber;
      this.questForm.patchValue({ [fieldName]: wholeNumber });
    }
  }

  get today(): string {
    return new Date().toISOString().split('T')[0];
  }

  ngOnInit() {
    this.questForm = this.fb.group({
      treasure_hunt_title: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(100)]],
      no_of_xp: [1, [Validators.required, Validators.min(1)]],
      no_of_crypes: [0, [Validators.required, Validators.min(0)]],
      level_increase: [0, [Validators.required, Validators.min(0)]],
      reward_title: [''],
      mythica_ID: ['', Validators.required],
      hunt_latitude: ['', [Validators.required, this.validateLatitude]],
      hunt_longitude: ['', [Validators.required, this.validateLongitude]],
      premium_hunt: [false],
      hunt_package: [],
      price_level: [''],
      language: ['german', Validators.required],
      default_image: ['chest', Validators.required],
      treasure_hunt_start_date: ['', [Validators.required]],
      treasure_hunt_end_date: ['', [Validators.required]],
      questions: this.fb.array([]),
      qr_code: [''],
      have_qr: [false],
    }, { validators: this.dateRangeValidator });

    this.questForm.get('premium_hunt')?.valueChanges.subscribe(() => {
      this.syncPriceLevelValidators();
    });
    this.syncPriceLevelValidators();

    this.getAllCreatures()
    this.getProductDetails()
  }

  syncPriceLevelValidators() {
    const ctrl = this.questForm?.get('price_level');
    if (!ctrl) return;
    if (this.isPremiumHunt) {
      ctrl.setValidators([Validators.required]);
    } else {
      ctrl.clearValidators();
      ctrl.setValue('');
    }
    ctrl.updateValueAndValidity({ emitEvent: false });
  }

  getProductDetails() {
    this.sp.show();
    this.api.get('hunt/get_hunt_by_id/' + this.Id)
      .then((response: any) => {
        this.sp.hide();
        this.questForm.controls['treasure_hunt_title'].setValue(response?.data?.treasure_hunt_title);
        this.questForm.controls['no_of_xp'].setValue(response?.data?.no_of_xp);
        this.questForm.controls['no_of_crypes'].setValue(response?.data?.no_of_crypes);
        this.questForm.controls['level_increase'].setValue(response?.data?.level_increase);
        this.questForm.controls['premium_hunt'].setValue(
          response?.data?.premium_hunt === true || response?.data?.premium_hunt === 'true'
            ? 'true'
            : 'false'
        );
        this.questForm.controls['have_qr'].setValue(response?.data?.have_qr);
        this.questForm.controls['hunt_package'].setValue(response?.data?.hunt_package);
        this.questForm.controls['language'].setValue(response?.data?.language || 'german');
        this.questForm.controls['default_image'].setValue(response?.data?.default_image || 'chest');
        this.questForm.controls['price_level'].setValue(response?.data?.price_level || '');
        this.questForm.controls['mythica_ID'].setValue(response?.data?.mythicaID);
        this.questForm.controls['hunt_latitude'].setValue(response?.data?.location?.coordinates[0]);
        this.questForm.controls['hunt_longitude'].setValue(response?.data?.location?.coordinates[1]);
        
        // Format dates properly for date input (YYYY-MM-DD format)
        const startRaw = response?.data?.treasure_hunt_start_date || response?.data?.mission_start_date;
        const endRaw = response?.data?.treasure_hunt_end_date || response?.data?.mission_end_date;
        const startDate = moment(startRaw).format("YYYY-MM-DD");
        const endDate = moment(endRaw).format("YYYY-MM-DD");
        this.questForm.controls['treasure_hunt_start_date'].setValue(startDate);
        this.questForm.controls['treasure_hunt_end_date'].setValue(endDate);

        this.currentListImage = response?.data?.treasure_hunt_image || null;
        this.syncPriceLevelValidators();
        
        this.rewardFile = response?.data?.reward_file;
        this.existingRewardPreview = response?.data?.reward_preview || '';
        this.questForm.controls['reward_title']?.setValue(response?.data?.reward_title || '');
        this.QrCode = response?.data?.qr_code != "" ? response?.data?.qr_code : Math.floor(new Date().valueOf() * Math.random()).toString()+(new Date().getTime()).toString(36);
        
        if(response?.data?.quiz && response?.data?.quiz.length > 0){
          let sorted = response?.data?.quiz.sort((a:any, b:any) => a.quiz_sort - b.quiz_sort);
          sorted.forEach((quiz:any) => {
            const questionGroup = this.newQuestion(quiz?.quiz_sort);
            questionGroup.patchValue({
              treasure_hunt_title: quiz.treasure_hunt_title,
              latitude: quiz.location.coordinates[0],
              longitude: quiz.location.coordinates[1],
              mythica: quiz.mythica._id,
              treasure_hunt_id: quiz.treasure_hunt_id,
              quiz_file: quiz.quiz_file
            });
    
            const options = questionGroup.get('options') as FormArray;
            options.clear();
            quiz.options.forEach((option:any) => {
              options.push(this.fb.group({
                option: [option.answer, Validators.required],
                correct: [option.correct_option, Validators.required]
              }));
            });
    
            this.questions.push(questionGroup);
          });
        } else {
          this.addQuestion();
        }

      }).catch((error) => {
        this.sp.hide();
      });
  }

  get f() { return this.questForm?.controls; }
  get questions() : FormArray {  
    return this.questForm.get("questions") as FormArray  
  }  

  async getAllCreatures() {
    this.allCreatures = [];
    this.api.get('creature/get_all')
    .then((response: any) => {
        this.sp.hide();
        this.allCreatures = response?.data;
    }).catch((error: any) => {
      this.sp.hide();
    });
  }
     
  newQuestion(sort:any): FormGroup {  
    return this.fb.group({  
      treasure_hunt_title: ['', Validators.required],  
      latitude: ['', [Validators.required, this.validateLatitude]],
      longitude: ['', [Validators.required, this.validateLongitude]],
      mythica: ['', Validators.required],
      treasure_hunt_id: '1',
      sort,
      options: this.fb.array([
        this.createOption(), 
        this.createOption(), 
        this.createOption(), 
        this.createOption()
      ])
    })  
  }  

  getOptions(questionIndex: number): FormArray {
    return this.questions.at(questionIndex).get('options') as FormArray;
  }

  createOption(): FormGroup {
    return this.fb.group({
      option: ['', Validators.required],
      correct: [false]
    });
  }
     
  addQuestion() {
    this.questions.push(this.newQuestion(this.questions.length + 1));
  }

  removeQuestion(i: number) {
    if (this.questions.length <= 1) {
      return;
    }
    this.questions.removeAt(i);
    this.optionFiles.splice(i, 1);
    this.questions.controls.forEach((ctrl, idx) => {
      ctrl.get('sort')?.setValue(idx + 1);
    });
  } 

  clearQuestionValidators() {
    const questionsArray = this.questForm.get('questions') as FormArray;
    questionsArray.controls.forEach(control => {
      control.clearValidators();
      control.updateValueAndValidity();
    });
    questionsArray.clearValidators();
    questionsArray.updateValueAndValidity();
  }

  onSubmit(){
    this.submitted = true;
    
    // Additional validation for numeric fields FIRST (before form validation check)
    const formValue = this.questForm.value;
    
    // Validate latitude and longitude FIRST - check for empty, zero, or invalid values
    // Get the actual input element value to catch "0000" before it's converted
    const latInput = document.querySelector('[formControlName="hunt_latitude"]') as HTMLInputElement;
    const lngInput = document.querySelector('[formControlName="hunt_longitude"]') as HTMLInputElement;
    
    const latControl = this.questForm.get('hunt_latitude');
    const lngControl = this.questForm.get('hunt_longitude');
    
    // Get raw input value first (before conversion)
    const latRawValue = latInput?.value || latControl?.value;
    const lngRawValue = lngInput?.value || lngControl?.value;
    
    // Convert to string to check original input
    const latStr = String(latRawValue || '').trim();
    const lngStr = String(lngRawValue || '').trim();
    
    // Check if empty or zero (including "0", "0000", etc.) - do this BEFORE form validation
    // Also check if the parsed value is exactly 0
    const latNum = parseFloat(latStr);
    const lngNum = parseFloat(lngStr);
    
    if (!latStr || latStr === '' || latStr === '0' || latNum === 0 || isNaN(latNum)) {
      Swal.fire("Validation Error!", "Please enter a valid Hunt Latitude (cannot be 0 or empty)", "error");
      latControl?.setErrors({ invalidLatitude: true });
      latControl?.markAsTouched();
      // Force form to be invalid
      this.questForm.setErrors({ ...this.questForm.errors, invalidLatitude: true });
      return;
    }
    
    if (!lngStr || lngStr === '' || lngStr === '0' || lngNum === 0 || isNaN(lngNum)) {
      Swal.fire("Validation Error!", "Please enter a valid Hunt Longitude (cannot be 0 or empty)", "error");
      lngControl?.setErrors({ invalidLongitude: true });
      lngControl?.markAsTouched();
      // Force form to be invalid
      this.questForm.setErrors({ ...this.questForm.errors, invalidLongitude: true });
      return;
    }
    
    if (latNum < -90 || latNum > 90) {
      Swal.fire("Validation Error!", "Hunt Latitude must be between -90 and 90", "error");
      latControl?.setErrors({ invalidLatitude: true });
      latControl?.markAsTouched();
      this.questForm.setErrors({ ...this.questForm.errors, invalidLatitude: true });
      return;
    }
    
    if (lngNum < -180 || lngNum > 180) {
      Swal.fire("Validation Error!", "Hunt Longitude must be between -180 and 180", "error");
      lngControl?.setErrors({ invalidLongitude: true });
      lngControl?.markAsTouched();
      this.questForm.setErrors({ ...this.questForm.errors, invalidLongitude: true });
      return;
    }
    
    // Now check if form is valid - this will trigger all validators
    if (!this.questForm.valid) {
      const errors = [];
      if (this.f['treasure_hunt_title']?.errors) errors.push('Treasure Hunt Title');
      if (this.f['no_of_xp']?.errors) errors.push('No of XP');
      if (this.f['no_of_crypes']?.errors) errors.push('No of Crypes');
      if (this.f['level_increase']?.errors) errors.push('Level Increase');
      if (this.f['mythica_ID']?.errors) errors.push('Mythica');
      if (this.f['hunt_latitude']?.errors) {
        if (this.f['hunt_latitude'].errors['invalidLatitude']) {
          Swal.fire("Validation Error!", "Hunt Latitude must be between -90 and 90 (cannot be 0)", "error");
        } else {
          errors.push('Hunt Latitude');
        }
        return;
      }
      if (this.f['hunt_longitude']?.errors) {
        if (this.f['hunt_longitude'].errors['invalidLongitude']) {
          Swal.fire("Validation Error!", "Hunt Longitude must be between -180 and 180 (cannot be 0)", "error");
        } else {
          errors.push('Hunt Longitude');
        }
        return;
      }
      if (this.f['treasure_hunt_start_date']?.errors) errors.push('Start Date');
      if (this.f['treasure_hunt_end_date']?.errors) errors.push('End Date');
      
      if (errors.length > 0) {
        Swal.fire("Validation Error!", `Please fix errors in: ${errors.join(', ')}`, "error");
      }
      return; // Don't proceed if form is invalid
    }
    
    // Additional validation for numeric fields
    if (formValue.no_of_xp <= 0 || isNaN(formValue.no_of_xp)) {
      Swal.fire("Validation Error!", "No of XP must be greater than 0", "error");
      this.questForm.patchValue({ no_of_xp: 1 });
      return;
    }
    
    if (formValue.no_of_crypes < 0 || isNaN(formValue.no_of_crypes)) {
      Swal.fire("Validation Error!", "No of Crypes cannot be negative", "error");
      this.questForm.patchValue({ no_of_crypes: 0 });
      return;
    }
    
    if (formValue.level_increase < 0 || isNaN(formValue.level_increase)) {
      Swal.fire("Validation Error!", "Level Increase cannot be negative", "error");
      this.questForm.patchValue({ level_increase: 0 });
      return;
    }
    
    // Validate dates
    const startDate = new Date(formValue.treasure_hunt_start_date);
    const endDate = new Date(formValue.treasure_hunt_end_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    if (startDate < today) {
      Swal.fire("Validation Error!", "Start date cannot be in the past", "error");
      return;
    }
    
    if (endDate < startDate) {
      Swal.fire("Validation Error!", "End date cannot be before start date", "error");
      return;
    }
    
    // Validate quiz questions
    if (!formValue.questions?.length) {
      Swal.fire("Validation Error!", "Please add at least one question", "error");
      return;
    }
    const result = this.findEmptyFields(this.questForm?.value?.questions);
    if (result.some((question: any) => question.emptyFields.length > 0)) {
      this.clearQuestionValidators();
      const message = result.map((question: any) =>
        `Question ${question.questionNumber} is missing: ${question.emptyFields.join(', ')}.`).join('\n');
      Swal.fire("Validation Error!", message, "error");
      return;
    }
    
    // Validate quiz latitudes and longitudes
    for (let i = 0; i < formValue.questions.length; i++) {
      const q = formValue.questions[i];
      const qLatStr = String(q.latitude || '').trim();
      const qLngStr = String(q.longitude || '').trim();
      
      // Check for zero values
      const qLatNum = parseFloat(qLatStr);
      const qLngNum = parseFloat(qLngStr);
      
      if (!qLatStr || qLatStr === '' || qLatStr === '0' || qLatNum === 0 || isNaN(qLatNum)) {
        Swal.fire("Validation Error!", `Quiz ${i + 1}: Please enter a valid Latitude (cannot be 0 or empty)`, "error");
        return;
      }
      
      if (!qLngStr || qLngStr === '' || qLngStr === '0' || qLngNum === 0 || isNaN(qLngNum)) {
        Swal.fire("Validation Error!", `Quiz ${i + 1}: Please enter a valid Longitude (cannot be 0 or empty)`, "error");
        return;
      }
      
      if (qLatNum < -90 || qLatNum > 90) {
        Swal.fire("Validation Error!", `Quiz ${i + 1}: Latitude must be between -90 and 90`, "error");
        return;
      }
      
      if (qLngNum < -180 || qLngNum > 180) {
        Swal.fire("Validation Error!", `Quiz ${i + 1}: Longitude must be between -180 and 180`, "error");
        return;
      }
    }
    
    // All validations passed, submit the form
    this._sendSaveRequest(this.questForm.value);
  }

  _sendSaveRequest(formData: any) {
    const fD = new FormData();

    fD.append('treasure_hunt_title', formData?.treasure_hunt_title);
    fD.append('no_of_xp', formData?.no_of_xp);
    fD.append('no_of_crypes', formData?.no_of_crypes);
    fD.append('level_increase', formData?.level_increase);
    fD.append('reward_title', formData?.reward_title || '');
    fD.append('reward_preview', this.existingRewardPreview || '');
    fD.append('mythica_ID', formData?.mythica_ID);
    fD.append('hunt_latitude', formData?.hunt_latitude);
    fD.append('hunt_longitude', formData?.hunt_longitude);
    fD.append('premium_hunt', formData?.premium_hunt);
    fD.append('hunt_package', formData?.hunt_package);
    fD.append('language', formData?.language || 'german');
    fD.append('default_image', formData?.default_image || 'chest');
    if (this.isPremiumHunt && formData?.price_level) {
      fD.append('price_level', formData.price_level);
    }
    fD.append('treasure_hunt_start_date', formData?.treasure_hunt_start_date);
    fD.append('treasure_hunt_end_date', formData?.treasure_hunt_end_date);
    fD.append('have_qr', formData?.have_qr);
    if(formData?.have_qr === 'true' || formData?.have_qr === true){
      fD.append('qr_code', this.QrCode);
    }
    fD.append('questions', JSON.stringify(formData?.questions));
    this.optionFiles.forEach((file, index) => {
      if (file) {
        fD.append(`option${index + 1}`, file, file.name);
      }
    });
    if(this.reward){
      fD.append('reward', this.reward!, this.reward?.name);
    }
    if (this.rewardPreview) {
      fD.append('reward_preview', this.rewardPreview, this.rewardPreview.name);
    }
    if (this.listImage) {
      fD.append('treasure_hunt_image', this.listImage, this.listImage.name);
    }
    this.sp.show();
    this.api.postImageData('hunt/updateTreasureHuntAdmin/'+this.Id, fD)
      .then((response: any) => {
        this.sp.hide();
        setTimeout(() => {
          this.helper.successToast("Treasure Hunt Updated Successfully");
        }, 1000);
        setTimeout(() => {
          this.router.navigate(['hunt/list-hunt']);
        }, 2000);
      })
      .catch((error) => {
        this.sp.hide();
        Swal.fire("Treasure Hunt!", error?.error?.message || "There is an error, please try again", "error");
      });
  }

  findEmptyFields(quizData:any) {
    let emptyFieldsQuestions:any = [];

    quizData.forEach((question:any, index:any) => {
        let emptyFields = [];

        if (question.treasure_hunt_title === '') {
            emptyFields.push('treasure_hunt_title');
        }
        if (question.latitude === '') {
          emptyFields.push('latitude');
        }
         if (question.longitude === '') {
          emptyFields.push('longitude');
        }
        if (question.mythica === '') {
            emptyFields.push('mythica');
        }

        question.options.forEach((option:any, optIndex:any) => {
            if (option.option === '') {
                emptyFields.push(`option ${optIndex + 1}`);
            }
        });

        if (emptyFields.length > 0) {
            emptyFieldsQuestions.push({
                questionNumber: index + 1,
                emptyFields: emptyFields
            });
        }
    });

    return emptyFieldsQuestions;
  }

  async onFileSelected(event: any, type: string | number) {
    const file: File | undefined = event?.target?.files?.[0];
    if (!file) {
      return;
    }
    if (type === 'reward') {
      if (!isPdf(file)) {
        Swal.fire("Validation Error!", "Reward file must be a PDF", "error");
        event.target.value = '';
        return;
      }
      this.reward = file;
      if (!this.rewardPreviewManual) {
        try {
          this.rewardPreview = await generatePdfPreview(file);
        } catch {
          this.rewardPreview = undefined;
        }
      }
      return;
    }
    if (type === 'reward_preview') {
      if (!isJpegOrPng(file)) {
        Swal.fire("Validation Error!", "Reward preview must be JPG or PNG", "error");
        event.target.value = '';
        return;
      }
      this.rewardPreview = file;
      this.rewardPreviewManual = true;
      return;
    }
    if (isJpegOrPng(file)) {
      const sizeError = await assertMinWidth(file);
      if (sizeError) {
        Swal.fire("Validation Error!", this.translate.instant('FORMS.IMAGE_TOO_NARROW'), "error");
        event.target.value = '';
        return;
      }
    }
    const index = typeof type === 'number' ? type : parseInt(String(type).replace('option', ''), 10) - 1;
    if (!Number.isNaN(index) && index >= 0) {
      this.optionFiles[index] = file;
    }
  }

  onListImageSelected(event: any) {
    const file: File | undefined = event?.target?.files?.[0];
    if (!file) {
      this.listImage = undefined;
      this.listImagePreview = null;
      return;
    }
    const okType = ['image/jpeg', 'image/png', 'image/jpg'].includes(file.type)
      || /\.(jpe?g|png)$/i.test(file.name);
    if (!okType) {
      Swal.fire("Validation Error!", "Please upload a JPG or PNG image", "error");
      event.target.value = '';
      return;
    }
    if (file.size > 1024 * 1024) {
      Swal.fire("Validation Error!", "Image must be max. 1 MB", "error");
      event.target.value = '';
      return;
    }
    this.listImage = file;
    const reader = new FileReader();
    reader.onload = () => {
      this.listImagePreview = reader.result as string;
    };
    reader.readAsDataURL(file);
  }

  onLatitudeInput(event: any) {
    const value = event.target.value;
    const numValue = parseFloat(value);
    
    // If the value is 0 or "0000", clear it and set error
    if (value === '0' || value === '0000' || numValue === 0) {
      event.target.value = '';
      this.questForm.get('hunt_latitude')?.setValue('');
      this.questForm.get('hunt_latitude')?.setErrors({ invalidLatitude: true });
    } else if (value && !isNaN(numValue)) {
      // Clear errors if valid
      if (numValue >= -90 && numValue <= 90 && numValue !== 0) {
        this.questForm.get('hunt_latitude')?.setErrors(null);
      }
    }
  }

  onLongitudeInput(event: any) {
    const value = event.target.value;
    const numValue = parseFloat(value);
    
    // If the value is 0 or "0000", clear it and set error
    if (value === '0' || value === '0000' || numValue === 0) {
      event.target.value = '';
      this.questForm.get('hunt_longitude')?.setValue('');
      this.questForm.get('hunt_longitude')?.setErrors({ invalidLongitude: true });
    } else if (value && !isNaN(numValue)) {
      // Clear errors if valid
      if (numValue >= -180 && numValue <= 180 && numValue !== 0) {
        this.questForm.get('hunt_longitude')?.setErrors(null);
      }
    }
  }
}
