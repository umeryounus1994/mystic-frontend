import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { RestApiService } from '../../../services/api/rest-api.service';
import { NgxSpinnerService } from 'ngx-spinner';
import { HelperService } from '../../../services/helper/helper.service';
import { ActivatedRoute, Router } from '@angular/router';
import { SafeUrl } from '@angular/platform-browser';
import { TranslateService } from '@ngx-translate/core';
import Swal from 'sweetalert2';
import { assertGroupImage, generatePdfPreview, isJpegOrPng, isPdf } from '../../../services/media/adventure-media';

@Component({
  selector: 'app-edit-quest-group',
  templateUrl: './edit-quest-group.component.html',
  styleUrl: './edit-quest-group.component.scss'
})
export class EditQuestGroupComponent implements OnInit {
  questForm: FormGroup | any;
  submitted = false;
  public QrCode: string = "";
  public qrCodeDownloadLink: SafeUrl = "";
  reward: File | undefined = undefined;
  rewardPreview: File | undefined = undefined;
  rewardPreviewManual = false;
  image: File | undefined = undefined;
  groupId = "";
  existingRewardFile = "";
  existingRewardPreview = "";
  existingImage = "";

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
        this.groupId = params['groupId'] || params['Id'];
      }
    });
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
      qr_code: ['']
    });
    if (this.groupId) {
      this.loadGroup();
    }
  }

  get f() { return this.questForm?.controls; }

  loadGroup() {
    this.sp.show();
    this.api.get('quest/get_quest_group/' + this.groupId)
      .then((response: any) => {
        this.sp.hide();
        const g = response?.data;
        this.QrCode = g?.qr_code || '';
        this.existingRewardFile = g?.reward_file || '';
        this.existingRewardPreview = g?.reward_preview || '';
        this.existingImage = g?.image || '';
        this.questForm.patchValue({
          quest_group_name: g?.quest_group_name,
          no_of_crypes: g?.no_of_crypes,
          group_package: g?.group_package || 'Bronze',
          price_level: g?.price_level || 'Free',
          description: g?.description || '',
          reward_title: g?.reward_title || '',
          qr_code: g?.qr_code
        });
      })
      .catch(() => {
        this.sp.hide();
        Swal.fire(this.translate.instant('QUEST_GROUP.QUEST_GROUP'), this.translate.instant('MESSAGES.ERROR_TRY_AGAIN'), "error");
      });
  }

  onSubmit() {
    this.submitted = true;
    if (this.questForm?.valid) {
      this._sendSaveRequest(this.questForm.value);
    }
  }

  _sendSaveRequest(formData: any) {
    this.sp.show();
    const fD = new FormData();
    fD.append('quest_group_name', formData?.quest_group_name);
    fD.append('group_package', formData?.group_package || 'Bronze');
    fD.append('price_level', formData?.price_level || 'Free');
    fD.append('description', formData?.description || '');
    fD.append('reward_title', formData?.reward_title || '');
    fD.append('no_of_crypes', formData?.no_of_crypes);
    fD.append('qr_code', formData?.qr_code);
    if (this.reward) {
      fD.append('reward', this.reward!, this.reward?.name);
    }
    if (this.rewardPreview) {
      fD.append('reward_preview', this.rewardPreview, this.rewardPreview.name);
    }
    if (this.image) {
      fD.append('image', this.image!, this.image?.name);
    }
    this.api.postImageData('quest/editQuestGroup/' + this.groupId, fD)
      .then(() => {
        this.sp.hide();
        setTimeout(() => {
          this.helper.successToast(this.translate.instant('QUEST_GROUP.UPDATED_SUCCESSFULLY'));
        }, 500);
        setTimeout(() => {
          this.router.navigate(['quest/list-quest-group']);
        }, 1200);
      })
      .catch(() => {
        this.sp.hide();
        Swal.fire(this.translate.instant('QUEST_GROUP.QUEST_GROUP'), this.translate.instant('MESSAGES.ERROR_TRY_AGAIN'), "error");
      });
  }

  async onFileSelected(event: any, type: string) {
    const file = event.target.files[0];
    if (!file) {
      return;
    }
    if (type == 'reward') {
      if (!isPdf(file)) {
        Swal.fire(this.translate.instant('QUEST_GROUP.QUEST_GROUP'), 'Reward file must be a PDF', 'error');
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
        Swal.fire(this.translate.instant('QUEST_GROUP.QUEST_GROUP'), 'Reward preview must be JPG or PNG', 'error');
        event.target.value = '';
        return;
      }
      this.rewardPreview = file;
      this.rewardPreviewManual = true;
    }
    if (type == 'image') {
      if (file && file.size > 2 * 1024 * 1024) {
        Swal.fire(this.translate.instant('QUEST_GROUP.QUEST_GROUP'), this.translate.instant('QUEST_GROUP.IMAGE_TOO_LARGE'), 'error');
        event.target.value = '';
        this.image = undefined;
        return;
      }
      const sizeError = await assertGroupImage(file);
      if (sizeError) {
        Swal.fire(this.translate.instant('QUEST_GROUP.QUEST_GROUP'), this.translate.instant('QUEST_GROUP.IMAGE_TOO_SMALL'), 'error');
        event.target.value = '';
        this.image = undefined;
        return;
      }
      this.image = file;
    }
  }
}
