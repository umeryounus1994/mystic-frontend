import { Component, OnInit } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { RestApiService } from '../../../services/api/rest-api.service';
import { NgxSpinnerService } from 'ngx-spinner';
import { HelperService } from '../../../services/helper/helper.service';
import { ActivatedRoute, Router } from '@angular/router';
import { SafeUrl } from '@angular/platform-browser';
import { TranslateService } from '@ngx-translate/core';
import Swal from 'sweetalert2';
import { assertGroupImage, generatePdfPreview, isJpegOrPng, isPdf } from '../../../services/media/adventure-media';

@Component({
  selector: 'app-create-quest-group',
  templateUrl: './create-quest-group.component.html',
  styleUrl: './create-quest-group.component.scss'
})
export class CreateQuestGroupComponent implements OnInit {
  questForm: FormGroup | any;
  submitted = false;
  public QrCode: string = "";
  public qrCodeDownloadLink: SafeUrl = "";
  allCreatures: any = [];
  reward: File | undefined = undefined;
  rewardPreview: File | undefined = undefined;
  rewardPreviewManual = false;
  image: File | undefined = undefined;

  constructor(
    private api: RestApiService, 
    private sp: NgxSpinnerService, 
    private helper: HelperService,
    public router: Router, 
    private fb: FormBuilder, 
    private route: ActivatedRoute,
    public translate: TranslateService
  ) {
      this.QrCode = Math.floor(new Date().valueOf() * Math.random()).toString()+(new Date().getTime()).toString(36);
  }
  onChangeURL(url: SafeUrl) {
    this.qrCodeDownloadLink = url;
  }
  ngOnInit() {
    this.questForm = this.fb.group({
      quest_group_name: ['', [Validators.required, Validators.minLength(5)]],
      no_of_crypes: ['', Validators.required],
      group_package: ['Bronze'],
      price_level: ['Free', Validators.required],
      description: ['', Validators.maxLength(200)],
      reward_title: [''],
      qr_code: [this.QrCode]
    });
  }
  get f() { return this.questForm?.controls; }
     
  newQuestion(): FormGroup {  
    return this.fb.group({  
      answer: '',  
      correct_option: false,  
      quest_id: ''
    })  
  }     
  onSubmit(){
    this.submitted = true;
    if (this.questForm?.valid) {
      if (!this.image) {
        Swal.fire(this.translate.instant('QUEST_GROUP.QUEST_GROUP'), this.translate.instant('QUEST_GROUP.IMAGE_REQUIRED'), "error");
        return;
      }
      this._sendSaveRequest(this.questForm.value);
    }
  }
  _sendSaveRequest(formData: any) {
    this.sp.show();
    let questions = formData.questions;
    const fD = new FormData();
    fD.append('quest_group_name', formData?.quest_group_name);
    fD.append('group_package', formData?.group_package || 'Bronze');
    fD.append('price_level', formData?.price_level || 'Free');
    fD.append('description', formData?.description || '');
    fD.append('reward_title', formData?.reward_title || '');
    fD.append('no_of_crypes', formData?.no_of_crypes);
    fD.append('qr_code', formData?.qr_code);
    if(this.reward){
      fD.append('reward', this.reward!, this.reward?.name);
    }
    if (this.rewardPreview) {
      fD.append('reward_preview', this.rewardPreview, this.rewardPreview.name);
    }
    if(this.image){
      fD.append('image', this.image!, this.image?.name);
    }
    delete formData.questions;
    this.api.postImageData('quest/createQuestGroup', fD)
      .then((response: any) => {
          this.sp.hide();
          setTimeout(() => {
            this.helper.successToast(this.translate.instant('QUEST_GROUP.CREATED_SUCCESSFULLY'));
          }, 1000);
          setTimeout(() => {
            this.router.navigate(['quest/list-quest-group']);
          }, 2000);
      })
      .catch((error) => {
        this.sp.hide();
        Swal.fire(this.translate.instant('QUEST_GROUP.QUEST_GROUP'), this.translate.instant('MESSAGES.ERROR_TRY_AGAIN'), "error");
      });
  }
  async onFileSelected(event: any, type: string) {
    const file = event.target.files[0];
    if (!file) {
      return;
    }
    if(type == 'reward'){
      if (!isPdf(file)) {
        Swal.fire(this.translate.instant('QUEST_GROUP.QUEST_GROUP'), "Reward file must be a PDF", "error");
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
    }
    if (type == 'reward_preview') {
      if (!isJpegOrPng(file)) {
        Swal.fire(this.translate.instant('QUEST_GROUP.QUEST_GROUP'), "Reward preview must be JPG or PNG", "error");
        event.target.value = '';
        return;
      }
      this.rewardPreview = file;
      this.rewardPreviewManual = true;
    }
    if(type == 'image'){
      if (file && file.size > 2 * 1024 * 1024) {
        Swal.fire(this.translate.instant('QUEST_GROUP.QUEST_GROUP'), this.translate.instant('QUEST_GROUP.IMAGE_TOO_LARGE'), "error");
        event.target.value = '';
        this.image = undefined;
        return;
      }
      const sizeError = await assertGroupImage(file);
      if (sizeError) {
        Swal.fire(this.translate.instant('QUEST_GROUP.QUEST_GROUP'), this.translate.instant('QUEST_GROUP.IMAGE_TOO_SMALL'), "error");
        event.target.value = '';
        this.image = undefined;
        return;
      }
      this.image = file;
    }
  }
}
