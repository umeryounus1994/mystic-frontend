import { Component, OnInit } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { RestApiService } from '../../../services/api/rest-api.service';
import { NgxSpinnerService } from 'ngx-spinner';
import { HelperService } from '../../../services/helper/helper.service';
import { ActivatedRoute, Router } from '@angular/router';
import { SafeUrl } from '@angular/platform-browser';
import { TranslateService } from '@ngx-translate/core';
import Swal from 'sweetalert2';
import { AuthService } from '../../../services/auth/auth.service';
import { QuestUploadService } from '../../../services/quest/quest-upload.service';
import { assertMinWidth, generatePdfPreview, isJpegOrPng } from '../../../services/media/adventure-media';

@Component({
  selector: 'app-edit-quest',
  templateUrl: './edit-quest.component.html',
  styleUrl: './edit-quest.component.scss'
})
export class EditQuestComponent implements OnInit {
  questForm: FormGroup | any;
  submitted = false;
  public QrCode: string = "";
  public qrCodeDownloadLink: SafeUrl = "";
  allCreatures: any = [];
  allActivities: any = [];
  reward: File | undefined = undefined;
  rewardPreview: File | undefined = undefined;
  rewardPreviewManual = false;
  existingRewardPreview = '';
  Id = '';
  rewardFile = '';
  quest_file: File | undefined = undefined;
  option1: File | undefined = undefined;
  option2: File | undefined = undefined;
  option3: File | undefined = undefined;
  option4: File | undefined = undefined;
  option5: File | undefined = undefined;
  questimg = '';
  constructor(private api: RestApiService, private sp: NgxSpinnerService, private helper: HelperService,
    public router: Router, private fb: FormBuilder, private route: ActivatedRoute, private auth: AuthService,
    private questUpload: QuestUploadService, private translate: TranslateService) {
      this.route.queryParams.subscribe(params => {
        if (params && Object.keys(params).length > 0) {
          this.Id = params['Id'];
        }
      });
  }
  ngOnInit() {
    this.questForm = this.fb.group({
      quest_question: ['', [Validators.required, Validators.minLength(5)]],
      quest_title: ['', [Validators.required, Validators.minLength(5)]],
      description: ['', Validators.maxLength(200)],
      quest_password: [''], // Add password field
      activity_id: [''], // Add activity field
      quest_context: ['standalone'], // Add context field
      no_of_xp: ['', Validators.required],
      no_of_crypes: ['', Validators.required],
      level_increase: ['', Validators.required],
      reward_title: [''],
      mythica_ID: ['', Validators.required],
      quest_type: ['', Validators.required],
      questions: this.fb.array([])
    });
   
    this.getAllCreatures()
    this.getAllActivities() // Add this
    this.getProductDetails()
  }
  getProductDetails() {
    this.sp.show(); // Add spinner at start
    
    this.api.get('quest/get_quest_by_id/' + this.Id)
      .then((response: any) => {
        this.sp.hide();
        if(response?.data?.questQuiz && response?.data?.questQuiz.length < 1){
          this.addQuestion();
        }
        this.questForm.controls['quest_question'].setValue(response?.data?.quest?.quest_question);
        this.questForm.controls['quest_title'].setValue(response?.data?.quest?.quest_title);
        this.questForm.controls['description'].setValue(response?.data?.quest?.description || '');
        this.questForm.controls['quest_password'].setValue(response?.data?.quest?.quest_password || '');
        // Handle both populated and non-populated activity_id
        const activityId = response?.data?.quest?.activity_id?._id || response?.data?.quest?.activity_id || '';
        this.questForm.controls['activity_id'].setValue(activityId);
        this.questForm.controls['quest_context'].setValue(response?.data?.quest?.quest_context || 'standalone');
        this.questForm.controls['no_of_xp'].setValue(response?.data?.quest?.no_of_xp);
        this.questForm.controls['level_increase'].setValue(response?.data?.quest?.level_increase);
        this.questForm.controls['no_of_crypes'].setValue(response?.data?.quest?.no_of_crypes);
        this.questForm.controls['mythica_ID'].setValue(response?.data?.quest?.mythica_ID?._id);
        this.questForm.controls['quest_type'].setValue(response?.data?.quest?.quest_type || "simple");
        this.rewardFile = response?.data?.quest?.reward_file
        this.existingRewardPreview = response?.data?.quest?.reward_preview || '';
        this.questForm.controls['reward_title']?.setValue(response?.data?.quest?.reward_title || '');
        this.questimg = response?.data?.quest?.quest_image
        response?.data?.questQuiz?.forEach((question: any) => {
          this.questions().push(this.fb.group({
            answer: question.answer,
            correct_option: question.correct_option,
            answer_image: question.answer_image || ""
          }));
        });
      })
      .catch((error: any) => {
        this.sp.hide(); // Hide spinner on error
        console.error('Error loading quest details:', error);
      });
  }
  get f() { return this.questForm?.controls; }
  questions() : FormArray {  
    return this.questForm.get("questions") as FormArray  
  }  
  getAllCreatures() {
    this.allCreatures = [];
    this.api.get('creature/get_all')
    .then((response: any) => {
        this.sp.hide();
        this.allCreatures = response?.data;
    }).catch((error: any) => {
      this.sp.hide();
    });
  }
  getAllActivities() {
    this.allActivities = [];
    
    const queryParams = new URLSearchParams();
    queryParams.append('status', 'approved');
    queryParams.append('page', '1');
    queryParams.append('limit', '100');

    // Add partner_id only if user is a partner
    if (this.auth.isPartner) {
      queryParams.append('partner_id', this.auth.user._id.toString());
    }

    const endpoint = `activity/?${queryParams.toString()}`;
    
    this.api.get(endpoint)
      .then((response: any) => {
        this.allActivities = response?.data?.activities || [];
      }).catch((error: any) => {
        console.error('Error loading activities:', error);
      });
  }
  onActivityChange(event: any) {
    const activityId = event.target.value;
    if (activityId) {
      this.questForm.patchValue({ quest_context: 'activity_linked' });
    } else {
      this.questForm.patchValue({ quest_context: 'standalone' });
    }
  }
  newQuestion(): FormGroup {  
    return this.fb.group({  
      answer: '',  
      answer_image: '',
      correct_option: false,  
      quest_id: ''
    })  
  }     
  addQuestion() {  
    this.questions().push(this.newQuestion());  
  }  
  removeQuestion(i:number) {  
    this.questions().removeAt(i);  
  } 
  onSubmit(){
    this.submitted = true;
    if (this.questForm?.valid) {
      this._sendSaveRequest(this.questForm.value);
    }
  }
  async _sendSaveRequest(formData: any) {
    this.sp.show();

    try {
      const questTitle = formData?.quest_title || '';
      const validQuestions = (formData.questions || []).filter((q: any) => {
        const answer = (q?.answer || '').toString().trim();
        const hasImage = !!(q?.answer_image && String(q.answer_image).trim());
        return q && (answer.length > 0 || hasImage || q.correct_option === true || q.correct_option === 'true');
      });

      const optionFiles = [this.option1, this.option2, this.option3, this.option4, this.option5];
      for (let i = 0; i < validQuestions.length; i += 1) {
        const file = optionFiles[i];
        if (file) {
          validQuestions[i].answer_image = await this.questUpload.uploadFile(
            file,
            `option${i + 1}` as any,
            questTitle
          );
        }
      }

      const fD = new FormData();
      fD.append('quest_question', formData?.quest_question);
      fD.append('quest_title', formData?.quest_title);
      fD.append('description', formData?.description || '');
      if (formData?.quest_password) {
        fD.append('quest_password', formData?.quest_password);
      }
      if (formData?.activity_id) {
        fD.append('activity_id', formData?.activity_id);
      }
      fD.append('quest_context', formData?.quest_context);
      fD.append('no_of_xp', formData?.no_of_xp);
      fD.append('no_of_crypes', formData?.no_of_crypes);
      fD.append('level_increase', formData?.level_increase);
      fD.append('reward_title', formData?.reward_title || '');
      fD.append('mythica_ID', formData?.mythica_ID);
      fD.append('quest_type', formData?.quest_type);

      if (this.reward) {
        const rewardUrl = await this.questUpload.uploadFile(this.reward, 'reward', questTitle);
        fD.append('reward_file_url', rewardUrl);
      }
      if (this.rewardPreview) {
        const previewUrl = await this.questUpload.uploadFile(this.rewardPreview, 'reward_preview', questTitle);
        fD.append('reward_preview_url', previewUrl);
      } else if (this.existingRewardPreview) {
        fD.append('reward_preview_url', this.existingRewardPreview);
      }

      if (this.quest_file) {
        const questImageUrl = await this.questUpload.uploadFile(this.quest_file, 'quest_file', questTitle);
        fD.append('quest_image_url', questImageUrl);
      }

      fD.append('questions', JSON.stringify(validQuestions));

      await this.api.postImageData('quest/updateQuest/' + this.Id, fD);

      this.sp.hide();
      setTimeout(() => {
        this.helper.successToast("Quest Updated Successfully");
      }, 1000);
      setTimeout(() => {
        this.router.navigate(['quest/list-quest']);
      }, 2000);
    } catch (error: any) {
      this.sp.hide();
      if (error?.status === 401) {
        return;
      }
      const errorMessage =
        error?.error?.message ||
        error?.error?.error ||
        error?.message ||
        this.translate.instant('MESSAGES.UPLOAD_TO_STORAGE_FAILED');
      Swal.fire("Quest!", errorMessage, "error");
    }
  }
  async onFileSelected(event: any, type: string) {
    const file = event.target.files[0];
    if (!file) {
      return;
    }
    if (type == 'reward_preview') {
      if (!isJpegOrPng(file)) {
        Swal.fire("Validation Error!", "Reward preview must be JPG or PNG", "error");
        event.target.value = '';
        return;
      }
      this.rewardPreview = file;
      this.rewardPreviewManual = true;
      return;
    }
    if (!this.validateQuestUploadFile(file, 'pdf')) {
      event.target.value = '';
      return;
    }
    if(type == 'reward'){
      this.reward = file;
      if (!this.rewardPreviewManual) {
        try {
          this.rewardPreview = await generatePdfPreview(file);
        } catch {
          this.rewardPreview = undefined;
        }
      }
    }
  }
  async onFileSelectedQuest(event: any) {
    const file = event.target.files[0];
    if (!file) {
      return;
    }
    const questType = this.questForm?.value?.quest_type;
    if (!this.validateQuestUploadFile(file, questType)) {
      event.target.value = '';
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
    this.quest_file = file;
}
async onFileSelectedOptions(event: any, type: string) {
  const file = event.target.files[0];
  if (!file) {
    return;
  }
  if (!this.validateQuestUploadFile(file, 'image')) {
    event.target.value = '';
    return;
  }
  const sizeError = await assertMinWidth(file);
  if (sizeError) {
    Swal.fire("Validation Error!", this.translate.instant('FORMS.IMAGE_TOO_NARROW'), "error");
    event.target.value = '';
    return;
  }
  if(type == 'option1'){
    this.option1 = file;
  }
  if(type == 'option2'){
    this.option2 = file;
  }
  if(type == 'option3'){
    this.option3 = file;
  }
  if(type == 'option4'){
    this.option4 = file;
  } 
  if(type == 'option5'){
    this.option5 = file;
  } 
}

openExternalFile(fileUrl: string) {
  const url = String(fileUrl || '').trim();
  if (!url) {
    this.helper.infoToast('File not available');
    return;
  }

  if (this.isAndroidDevice() && this.isPdfFile(url)) {
    // Android browsers/webviews often block pdf popups/download attribute.
    window.location.href = url;
    return;
  }

  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  if (!opened) {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}

downloadExternalFile(fileUrl: string) {
  const url = String(fileUrl || '').trim();
  if (!url) {
    this.helper.infoToast('File not available');
    return;
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = '';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

private isPdfFile(url: string): boolean {
  return url.toLowerCase().includes('.pdf');
}

isVideoFile(fileUrl: string): boolean {
  const url = String(fileUrl || '').toLowerCase();
  return url.includes('.mp4') || url.includes('.webm') || url.includes('.mov') || url.includes('.m4v');
}

private isAndroidDevice(): boolean {
  return /android/i.test(navigator.userAgent || '');
}

  private validateQuestUploadFile(file: File, questType: string): boolean {
    const name = (file.name || '').toLowerCase();
    const isVideo = questType === 'video' || file.type.startsWith('video/') || name.endsWith('.mp4');
    const isJpgPng = file.type === 'image/jpeg' || file.type === 'image/png' || /\.(jpe?g|png)$/.test(name);
    const isMp4 = file.type === 'video/mp4' || name.endsWith('.mp4');
    if (questType === 'pdf') {
      if (!(file.type === 'application/pdf' || name.endsWith('.pdf'))) {
        Swal.fire("Validation Error!", "Reward file must be a PDF", "error");
        return false;
      }
    } else if (questType === 'image') {
      if (!isJpgPng) {
        Swal.fire("Validation Error!", this.translate.instant('FORMS.ANSWER_IMAGE_HINT'), "error");
        return false;
      }
    } else if (!isJpgPng && !isMp4) {
      Swal.fire("Validation Error!", this.translate.instant('FORMS.STATION_FILE_HINT'), "error");
      return false;
    }
    const maxSize = isVideo ? 100 * 1024 * 1024 : 10 * 1024 * 1024;

    if (file.size > maxSize) {
    Swal.fire(
      "Validation Error!",
      isVideo
        ? this.translate.instant('MESSAGES.VIDEO_FILE_TOO_LARGE')
        : this.translate.instant('MESSAGES.QUEST_FILE_TOO_LARGE'),
      "error"
    );
    return false;
  }

  return true;
}
}
